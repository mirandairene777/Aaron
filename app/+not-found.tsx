import { Link } from 'expo-router';
import { Text } from 'react-native';
import { Screen } from '../components/Screen';

export default function NotFoundScreen() {
  return (
    <Screen title="Page not found">
      <Link href="/">
        <Text className="font-semibold text-primary">Go to Today</Text>
      </Link>
    </Screen>
  );
}
