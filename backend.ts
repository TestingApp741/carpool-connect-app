import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import WebSocket, { WebSocketServer } from 'ws';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { body, validationResult, param, query } from 'express-validator';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { v4 as uuidv4 } from 'uuid';
import EventEmitter from 'events';

// --- In-memory data stores (replace with DB in production) ---
interface User {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  role: 'driver' | 'passenger' | 'admin';
  profile: {
    name: string;
    gender?: string;
    phone?: string;
    rating: number;
    reviews: Review[];
  };
  createdAt: Date;
}

interface Ride {
  id: string;
  driverId: string;
  origin: string;
  destination: string;
  dateTime: Date;
  availableSeats: number;
  preferences: {
    genderPreference?: string;
    music?: boolean;
    smoking?: boolean;
  };
  passengers: string[]; // userIds
  status: 'open' | 'full' | 'in_progress' | 'completed' | 'cancelled';
  chatRoomId: string;
  createdAt: Date;
}

interface ChatMessage {
  id: string;
  chatRoomId: string;
  senderId: string;
  message: string;
  timestamp: Date;
}

interface GPSLocation {
  userId: string;
  latitude: number;
  longitude: number;
  timestamp: Date;
}

interface Payment {
  id: string;
  rideId: string;
  payerId: string;
  amount: number;
  status: 'pending' | 'completed' | 'failed';
  createdAt: Date;
}

interface Review {
  reviewerId: string;
  rating: number;
  comment?: string;
  timestamp: Date;
}

interface AdminReport {
  id: string;
  type: string;
  content: any;
  createdAt: Date;
}

const users = new Map<string, User>();
const rides = new Map<string, Ride>();
const chatMessages = new Map<string, ChatMessage[]>();
const gpsLocations = new Map<string, GPSLocation>();
const payments = new Map<string, Payment>();
const adminReports: AdminReport[] = [];

// --- Config ---
const JWT_SECRET = process.env.JWT_SECRET || 'supersecretkey';
const BCRYPT_SALT_ROUNDS = 12;
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 4000;

// --- Event emitter for async processing ---
const eventBus = new EventEmitter();

// --- Express app setup ---
const app = express();
app.use(express.json());
app.use(cors());
app.use(helmet());
app.use(morgan('combined'));

// --- Utility functions ---
function generateJWT(user: User) {
  return jwt.sign(
    { userId: user.id, role: user.role },
    JWT_SECRET,
    { expiresIn: '12h' }
  );
}

function authenticateJWT(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authorization header missing or malformed' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { userId: string; role: string };
    (req as any).user = payload;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function authorizeRoles(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = (req as any).user;
    if (!user || !roles.includes(user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions' });
    }
    next();
  };
}

function validateRequest(req: Request, res: Response, next: NextFunction) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  next();
}

// --- Authentication APIs ---

app.post('/api/auth/register',
  body('username').isAlphanumeric().isLength({ min: 3, max: 30 }),
  body('email').isEmail(),
  body('password').isLength({ min: 8 }),
  body('role').isIn(['driver', 'passenger']),
  validateRequest,
  async (req: Request, res: Response) => {
    const { username, email, password, role } = req.body;
    if ([...users.values()].some(u => u.username === username || u.email === email)) {
      return res.status(409).json({ error: 'Username or email already exists' });
    }
    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    const newUser: User = {
      id: uuidv4(),
      username,
      email,
      passwordHash,
      role,
      profile: {
        name: '',
        rating: 0,
        reviews: []
      },
      createdAt: new Date()
    };
    users.set(newUser.id, newUser);
    const token = generateJWT(newUser);
    res.status(201).json({ token, userId: newUser.id });
  }
);

app.post('/api/auth/login',
  body('username').exists(),
  body('password').exists(),
  validateRequest,
  async (req: Request, res: Response) => {
    const { username, password } = req.body;
    const user = [...users.values()].find(u => u.username === username);
    if (!user) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    const passwordMatch = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    const token = generateJWT(user);
    res.json({ token, userId: user.id });
  }
);

// --- User profile management ---

app.get('/api/users/me', authenticateJWT, (req: Request, res: Response) => {
  const userId = (req as any).user.userId;
  const user = users.get(userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const { passwordHash, ...userSafe } = user;
  res.json(userSafe);
});

app.put('/api/users/me/profile',
  authenticateJWT,
  body('name').optional().isString().isLength({ min: 1, max: 100 }),
  body('gender').optional().isIn(['male', 'female', 'other']),
  body('phone').optional().isMobilePhone('any'),
  validateRequest,
  (req: Request, res: Response) => {
    const userId = (req as any).user.userId;
    const user = users.get(userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const { name, gender, phone } = req.body;
    if (name !== undefined) user.profile.name = name;
    if (gender !== undefined) user.profile.gender = gender;
    if (phone !== undefined) user.profile.phone = phone;
    users.set(userId, user);
    res.json({ message: 'Profile updated' });
  }
);

// --- Ride management ---

app.post('/api/rides',
  authenticateJWT,
  authorizeRoles('driver'),
  body('origin').isString().notEmpty(),
  body('destination').isString().notEmpty(),
  body('dateTime').isISO8601(),
  body('availableSeats').isInt({ min: 1 }),
  body('preferences').optional().isObject(),
  validateRequest,
  (req: Request, res: Response) => {
    const userId = (req as any).user.userId;
    const { origin, destination, dateTime, availableSeats, preferences } = req.body;
    const rideId = uuidv4();
    const newRide: Ride = {
      id: rideId,
      driverId: userId,
      origin,
      destination,
      dateTime: new Date(dateTime),
      availableSeats,
      preferences: {
        genderPreference: preferences?.genderPreference,
        music: preferences?.music,
        smoking: preferences?.smoking
      },
      passengers: [],
      status: 'open',
      chatRoomId: uuidv4(),
      createdAt: new Date()
    };
    rides.set(rideId, newRide);
    chatMessages.set(newRide.chatRoomId, []);
    res.status(201).json(newRide);
  }
);

app.get('/api/rides/search',
  authenticateJWT,
  query('origin').optional().isString(),
  query('destination').optional().isString(),
  query('dateTime').optional().isISO8601(),
  query('genderPreference').optional().isString(),
  validateRequest,
  (req: Request, res: Response) => {
    const { origin, destination, dateTime, genderPreference } = req.query;
    let results = [...rides.values()].filter(r => r.status === 'open');
    if (origin) results = results.filter(r => r.origin.toLowerCase().includes((origin as string).toLowerCase()));
    if (destination) results = results.filter(r => r.destination.toLowerCase().includes((destination as string).toLowerCase()));
    if (dateTime) {
      const dt = new Date(dateTime as string);
      results = results.filter(r => Math.abs(r.dateTime.getTime() - dt.getTime()) < 1000 * 60 * 60 * 24); // within 24h
    }
    if (genderPreference) {
      results = results.filter(r => r.preferences.genderPreference === genderPreference);
    }
    res.json(results);
  }
);

app.post('/api/rides/:rideId/join',
  authenticateJWT,
  authorizeRoles('passenger'),
  param('rideId').isUUID(),
  validateRequest,
  (req: Request, res: Response) => {
    const userId = (req as any).user.userId;
    const rideId = req.params.rideId;
    const ride = rides.get(rideId);
    if (!ride) return res.status(404).json({ error: 'Ride not found' });
    if (ride.status !== 'open') return res.status(400).json({ error: 'Ride is not open for joining' });
    if (ride.passengers.includes(userId)) return res.status(400).json({ error: 'Already joined this ride' });
    if (ride.availableSeats <= ride.passengers.length) return res.status(400).json({ error: 'No available seats' });
    ride.passengers.push(userId);
    if (ride.passengers.length >= ride.availableSeats) {
      ride.status = 'full';
    }
    rides.set(rideId, ride);
    eventBus.emit('rideStatusUpdate', ride);
    res.json({ message: 'Joined ride successfully' });
  }
);

app.post('/api/rides/:rideId/cancel',
  authenticateJWT,
  param('rideId').isUUID(),
  validateRequest,
  (req: Request, res: Response) => {
    const userId = (req as any).user.userId;
    const rideId = req.params.rideId;
    const ride = rides.get(rideId);
    if (!ride) return res.status(404).json({ error: 'Ride not found' });
    if (ride.driverId !== userId && !ride.passengers.includes(userId)) {
      return res.status(403).json({ error: 'Not authorized to cancel this ride' });
    }
    if (ride.status === 'cancelled' || ride.status === 'completed') {
      return res.status(400).json({ error: 'Ride already cancelled or completed' });
    }
    if (ride.driverId === userId) {
      ride.status = 'cancelled';
      rides.set(rideId, ride);
      eventBus.emit('rideStatusUpdate', ride);
      return res.json({ message: 'Ride cancelled' });
    } else {
      // passenger cancelling participation
      ride.passengers = ride.passengers.filter(pid => pid !== userId);
      if (ride.status === 'full') ride.status = 'open';
      rides.set(rideId, ride);
      eventBus.emit('rideStatusUpdate', ride);
      return res.json({ message: 'Left ride successfully' });
    }
  }
);

// --- Chat WebSocket and APIs ---

// WebSocket server setup
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws/chat' });

interface WSClient {
  userId: string;
  ws: WebSocket;
  chatRoomId?: string;
}

const wsClients = new Map<WebSocket, WSClient>();

// Authenticate WebSocket connection by token query param
function verifyWebSocketConnection(info: any, cb: (res: boolean, code?: number, message?: string) => void) {
  try {
    const url = new URL(info.req.url!, `http://${info.req.headers.host}`);
    const token = url.searchParams.get('token');
    if (!token) return cb(false, 401, 'Unauthorized: token missing');
    const payload = jwt.verify(token, JWT_SECRET) as { userId: string; role: string };
    (info.req as any).user = payload;
    cb(true);
  } catch {
    cb(false, 401, 'Unauthorized: invalid token');
  }
}

wss.on('connection', (ws, req) => {
  const user = (req as any).user;
  if (!user) {
    ws.close(1008, 'Unauthorized');
    return;
  }
  const client: WSClient = { userId: user.userId, ws };
  wsClients.set(ws, client);

  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data.toString());
      if (msg.type === 'joinRoom') {
        const ride = rides.get(msg.rideId);
        if (!ride) {
          ws.send(JSON.stringify({ type: 'error', message: 'Ride not found' }));
          return;
        }
        if (ride.driverId !== client.userId && !ride.passengers.includes(client.userId)) {
          ws.send(JSON.stringify({ type: 'error', message: 'Not authorized to join this chat' }));
          return;
        }
        client.chatRoomId = ride.chatRoomId;
        ws.send(JSON.stringify({ type: 'joinedRoom', chatRoomId: ride.chatRoomId }));
      } else if (msg.type === 'chatMessage') {
        if (!client.chatRoomId) {
          ws.send(JSON.stringify({ type: 'error', message: 'Join a chat room first' }));
          return;
        }
        const message: ChatMessage = {
          id: uuidv4(),
          chatRoomId: client.chatRoomId,
          senderId: client.userId,
          message: msg.message,
          timestamp: new Date()
        };
        const chatLog = chatMessages.get(client.chatRoomId) || [];
        chatLog.push(message);
        chatMessages.set(client.chatRoomId, chatLog);
        // Broadcast to all clients in same chatRoomId
        wsClients.forEach(c => {
          if (c.chatRoomId === client.chatRoomId) {
            c.ws.send(JSON.stringify({ type: 'chatMessage', message }));
          }
        });
      }
    } catch {
      ws.send(JSON.stringify({ type: 'error', message: 'Invalid message format' }));
    }
  });

  ws.on('close', () => {
    wsClients.delete(ws);
  });
});

// --- GPS tracking ---

app.post('/api/gps/update',
  authenticateJWT,
  body('latitude').isFloat({ min: -90, max: 90 }),
  body('longitude').isFloat({ min: -180, max: 180 }),
  validateRequest,
  (req: Request, res: Response) => {
    const userId = (req as any).user.userId;
    const { latitude, longitude } = req.body;
    gpsLocations.set(userId, { userId, latitude, longitude, timestamp: new Date() });
    res.json({ message: 'Location updated' });
  }
);

app.get('/api/gps/location/:userId',
  authenticateJWT,
  param('userId').isUUID(),
  validateRequest,
  (req: Request, res: Response) => {
    const userId = req.params.userId;
    const location = gpsLocations.get(userId);
    if (!location) return res.status(404).json({ error: 'Location not found' });
    res.json(location);
  }
);

// --- Ratings and reviews ---

app.post('/api/rides/:rideId/review',
  authenticateJWT,
  param('rideId').isUUID(),
  body('rating').isInt({ min: 1, max: 5 }),
  body('comment').optional().isString().isLength({ max: 500 }),
  validateRequest,
  (req: Request, res: Response) => {
    const userId = (req as any).user.userId;
    const rideId = req.params.rideId;
    const ride = rides.get(rideId);
    if (!ride) return res.status(404).json({ error: 'Ride not found' });
    if (ride.driverId !== userId && !ride.passengers.includes(userId)) {
      return res.status(403).json({ error: 'Not authorized to review this ride' });
    }
    const { rating, comment } = req.body;
    // Add review to driver or passengers accordingly
    if (userId === ride.driverId) {
      // Driver reviewing passengers
      ride.passengers.forEach(pid => {
        const passenger = users.get(pid);
        if (passenger) {
          passenger.profile.reviews.push({ reviewerId: userId, rating, comment, timestamp: new Date() });
          // Update average rating
          const total = passenger.profile.reviews.reduce((acc, r) => acc + r.rating, 0);
          passenger.profile.rating = total / passenger.profile.reviews.length;
          users.set(pid, passenger);
        }
      });
    } else {
      // Passenger reviewing driver
      const driver = users.get(ride.driverId);
      if (driver) {
        driver.profile.reviews.push({ reviewerId: userId, rating, comment, timestamp: new Date() });
        const total = driver.profile.reviews.reduce((acc, r) => acc + r.rating, 0);
        driver.profile.rating = total / driver.profile.reviews.length;
        users.set(driver.id, driver);
      }
    }
    res.json({ message: 'Review submitted' });
  }
);

// --- Payment processing (mock implementation) ---

app.post('/api/payments',
  authenticateJWT,
  body('rideId').isUUID(),
  body('amount').isFloat({ gt: 0 }),
  validateRequest,
  (req: Request, res: Response) => {
    const userId = (req as any).user.userId;
    const { rideId, amount } = req.body;
    const ride = rides.get(rideId);
    if (!ride) return res.status(404).json({ error: 'Ride not found' });
    if (ride.driverId !== userId && !ride.passengers.includes(userId)) {
      return res.status(403).json({ error: 'Not authorized to pay for this ride' });
    }
    const paymentId = uuidv4();
    const payment: Payment = {
      id: paymentId,
      rideId,
      payerId: userId,
      amount,
      status: 'pending',
      createdAt: new Date()
    };
    payments.set(paymentId, payment);
    // Simulate async payment processing
    setTimeout(() => {
      payment.status = 'completed';
      payments.set(paymentId, payment);
      eventBus.emit('paymentCompleted', payment);
    }, 2000);
    res.status(201).json({ paymentId, status: 'pending' });
  }
);

app.get('/api/payments/:paymentId',
  authenticateJWT,
  param('paymentId').isUUID(),
  validateRequest,
  (req: Request, res: Response) => {
    const payment = payments.get(req.params.paymentId);
    if (!payment) return res.status(404).json({ error: 'Payment not found' });
    res.json(payment);
  }
);

// --- Admin APIs ---

app.get('/api/admin/users',
  authenticateJWT,
  authorizeRoles('admin'),
  (req: Request, res: Response) => {
    const allUsers = [...users.values()].map(u => {
      const { passwordHash, ...safeUser } = u;
      return safeUser;
    });
    res.json(allUsers);
  }
);

app.get('/api/admin/rides',
  authenticateJWT,
  authorizeRoles('admin'),
  (req: Request, res: Response) => {
    res.json([...rides.values()]);
  }
);

app.get('/api/admin/reports',
  authenticateJWT,
  authorizeRoles('admin'),
  (req: Request, res: Response) => {
    res.json(adminReports);
  }
);

app.post('/api/admin/reports',
  authenticateJWT,
  authorizeRoles('admin'),
  body('type').isString(),
  body('content').exists(),
  validateRequest,
  (req: Request, res: Response) => {
    const report: AdminReport = {
      id: uuidv4(),
      type: req.body.type,
      content: req.body.content,
      createdAt: new Date()
    };
    adminReports.push(report);
    res.status(201).json(report);
  }
);

// --- Event listeners for async processing ---

eventBus.on('rideStatusUpdate', (ride: Ride) => {
  // Notify connected WebSocket clients about ride status changes
  wsClients.forEach(client => {
    if (client.chatRoomId === ride.chatRoomId) {
      client.ws.send(JSON.stringify({ type: 'rideStatusUpdate', ride }));
    }
  });
});

eventBus.on('paymentCompleted', (payment: Payment) => {
  // Notify payer about payment completion
  wsClients.forEach(client => {
    if (client.userId === payment.payerId) {
      client.ws.send(JSON.stringify({ type: 'paymentUpdate', payment }));
    }
  });
});

// --- Global error handler ---
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// --- Start server ---
server.listen(PORT, () => {
  console.log(`Backend server running on port ${PORT}`);
});