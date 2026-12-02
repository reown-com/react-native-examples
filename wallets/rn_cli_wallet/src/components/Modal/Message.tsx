import { ScrollView, StyleProp, StyleSheet, ViewStyle } from 'react-native';

import { useTheme } from '@/hooks/useTheme';
import { Spacing, BorderRadius } from '@/utils/ThemeUtil';
import { Text } from '@/components/Text';

interface IMessageProps {
  message: string;
  style?: StyleProp<ViewStyle>;
  showTitle?: boolean;
  title?: string;
}

export function Message({
  message,
  style,
  showTitle = true,
  title = 'Message',
}: IMessageProps) {
  const Theme = useTheme();

  if (!message) {
    return null;
  }

  return (
    <ScrollView
      bounces={false}
      nestedScrollEnabled
      style={[
        styles.container,
        { backgroundColor: Theme['foreground-primary'] },
        style,
      ]}
      contentContainerStyle={styles.content}
    >
      {showTitle && (
        <Text variant="lg-400" color="text-tertiary" style={styles.title}>
          {title}
        </Text>
      )}
      <Text variant="md-400" color="text-primary" style={styles.message}>
        {message}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: BorderRadius[4],
    maxHeight: 120,
  },
  content: {
    rowGap: Spacing[2],
    alignItems: 'flex-start',
    padding: Spacing[5],
  },
  title: {
    marginBottom: Spacing[1],
  },
  // Fill the card so long unbroken strings (addresses, hex) wrap instead of
  // overflowing it.
  message: {
    alignSelf: 'stretch',
  },
});
