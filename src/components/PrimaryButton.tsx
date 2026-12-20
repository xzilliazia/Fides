import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  type TouchableOpacityProps,
} from 'react-native';
import { COLORS, SIZES } from '../constants/theme';

interface PrimaryButtonProps extends TouchableOpacityProps {
  title: string;
  isLoading?: boolean;
}

export default function PrimaryButton({
  title,
  isLoading = false,
  disabled,
  style,
  ...props
}: PrimaryButtonProps) {
  const isDisabled = isLoading || disabled;

  return (
    <TouchableOpacity
      {...props}
      accessibilityRole={props.accessibilityRole ?? 'button'}
      accessibilityState={{ ...props.accessibilityState, disabled: isDisabled }}
      activeOpacity={0.82}
      style={[styles.button, style, isDisabled && styles.disabled]}
      disabled={isDisabled}
    >
      {isLoading ? (
        <ActivityIndicator color={COLORS.card} />
      ) : (
        <Text style={styles.buttonText}>{title}</Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: COLORS.primary,
    borderRadius: SIZES.radius,
    minHeight: 50,
    paddingHorizontal: 16,
    paddingVertical: 12,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  disabled: {
    opacity: 0.55,
  },
  buttonText: {
    color: COLORS.card,
    fontSize: 16,
    fontWeight: 'bold',
  },
});