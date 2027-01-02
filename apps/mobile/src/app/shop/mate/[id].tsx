// F153: the page of a gym mate from the old ranking is gone. An old link to it opens the Gym tab.
import { Redirect } from 'expo-router';

export default function OldMateLink() {
  return <Redirect href="/shop" />;
}
