import { Platform, StyleSheet } from 'react-native';

// Design tokens
const colors = {
  primary: '#007AFF',
  primaryDark: '#0051A8',
  secondary: '#34C759',
  secondaryDark: '#248A3D',
  backgroundLight: '#FFFFFF',
  backgroundDark: '#121212',
  textPrimaryLight: '#000000',
  textPrimaryDark: '#FFFFFF',
  textSecondaryLight: '#6E6E6E',
  textSecondaryDark: '#A1A1A1',
  error: '#FF3B30',
  warning: '#FF9500',
  success: '#34C759',
  borderLight: '#E5E5EA',
  borderDark: '#2C2C2E',
};

const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

const typography = {
  fontFamily: Platform.select({
    ios: 'System',
    android: 'Roboto',
    default: 'System',
  }),
  fontSizeSmall: 12,
  fontSizeRegular: 16,
  fontSizeLarge: 20,
  fontWeightRegular: '400' as const,
  fontWeightBold: '700' as const,
  lineHeightSmall: 18,
  lineHeightRegular: 24,
  lineHeightLarge: 28,
};

// Theme interface
export interface Theme {
  colors: typeof colors;
  spacing: typeof spacing;
  typography: typeof typography;
  isDark: boolean;
}

// Light theme
export const lightTheme: Theme = {
  colors: {
    primary: colors.primary,
    primaryDark: colors.primaryDark,
    secondary: colors.secondary,
    secondaryDark: colors.secondaryDark,
    backgroundLight: colors.backgroundLight,
    backgroundDark: colors.backgroundDark,
    textPrimaryLight: colors.textPrimaryLight,
    textPrimaryDark: colors.textPrimaryDark,
    textSecondaryLight: colors.textSecondaryLight,
    textSecondaryDark: colors.textSecondaryDark,
    error: colors.error,
    warning: colors.warning,
    success: colors.success,
    borderLight: colors.borderLight,
    borderDark: colors.borderDark,
  },
  spacing,
  typography,
  isDark: false,
};

// Dark theme
export const darkTheme: Theme = {
  colors: {
    primary: colors.primary,
    primaryDark: colors.primaryDark,
    secondary: colors.secondary,
    secondaryDark: colors.secondaryDark,
    backgroundLight: colors.backgroundLight,
    backgroundDark: colors.backgroundDark,
    textPrimaryLight: colors.textPrimaryLight,
    textPrimaryDark: colors.textPrimaryDark,
    textSecondaryLight: colors.textSecondaryLight,
    textSecondaryDark: colors.textSecondaryDark,
    error: colors.error,
    warning: colors.warning,
    success: colors.success,
    borderLight: colors.borderLight,
    borderDark: colors.borderDark,
  },
  spacing,
  typography,
  isDark: true,
};

// Common reusable styles
export const commonStyles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: spacing.md,
    backgroundColor: lightTheme.colors.backgroundLight,
  },
  containerDark: {
    flex: 1,
    paddingHorizontal: spacing.md,
    backgroundColor: darkTheme.colors.backgroundDark,
  },
  textPrimary: {
    fontFamily: typography.fontFamily,
    fontSize: typography.fontSizeRegular,
    fontWeight: typography.fontWeightRegular,
    color: lightTheme.colors.textPrimaryLight,
  },
  textPrimaryDark: {
    fontFamily: typography.fontFamily,
    fontSize: typography.fontSizeRegular,
    fontWeight: typography.fontWeightRegular,
    color: darkTheme.colors.textPrimaryDark,
  },
  textBold: {
    fontWeight: typography.fontWeightBold,
  },
  buttonPrimary: {
    backgroundColor: colors.primary,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPrimaryDark: {
    backgroundColor: colors.primaryDark,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    color: colors.backgroundLight,
    fontSize: typography.fontSizeRegular,
    fontWeight: typography.fontWeightBold,
  },
  buttonTextDark: {
    color: colors.backgroundDark,
    fontSize: typography.fontSizeRegular,
    fontWeight: typography.fontWeightBold,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: typography.fontSizeRegular,
    fontFamily: typography.fontFamily,
    color: colors.textPrimaryLight,
    backgroundColor: colors.backgroundLight,
  },
  inputDark: {
    borderWidth: 1,
    borderColor: colors.borderDark,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: typography.fontSizeRegular,
    fontFamily: typography.fontFamily,
    color: colors.textPrimaryDark,
    backgroundColor: colors.backgroundDark,
  },
  errorText: {
    color: colors.error,
    fontSize: typography.fontSizeSmall,
    marginTop: spacing.xs,
  },
});

// Utility function to get themed styles dynamically
export const getThemedStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      paddingHorizontal: theme.spacing.md,
      backgroundColor: theme.isDark
        ? theme.colors.backgroundDark
        : theme.colors.backgroundLight,
    },
    textPrimary: {
      fontFamily: theme.typography.fontFamily,
      fontSize: theme.typography.fontSizeRegular,
      fontWeight: theme.typography.fontWeightRegular,
      color: theme.isDark
        ? theme.colors.textPrimaryDark
        : theme.colors.textPrimaryLight,
    },
    buttonPrimary: {
      backgroundColor: theme.isDark
        ? theme.colors.primaryDark
        : theme.colors.primary,
      paddingVertical: theme.spacing.sm,
      paddingHorizontal: theme.spacing.lg,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonText: {
      color: theme.isDark
        ? theme.colors.backgroundDark
        : theme.colors.backgroundLight,
      fontSize: theme.typography.fontSizeRegular,
      fontWeight: theme.typography.fontWeightBold,
    },
    input: {
      borderWidth: 1,
      borderColor: theme.isDark
        ? theme.colors.borderDark
        : theme.colors.borderLight,
      borderRadius: 8,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.sm,
      fontSize: theme.typography.fontSizeRegular,
      fontFamily: theme.typography.fontFamily,
      color: theme.isDark
        ? theme.colors.textPrimaryDark
        : theme.colors.textPrimaryLight,
      backgroundColor: theme.isDark
        ? theme.colors.backgroundDark
        : theme.colors.backgroundLight,
    },
    errorText: {
      color: theme.colors.error,
      fontSize: theme.typography.fontSizeSmall,
      marginTop: theme.spacing.xs,
    },
  });

// Export design tokens for external usage
export { colors, spacing, typography };