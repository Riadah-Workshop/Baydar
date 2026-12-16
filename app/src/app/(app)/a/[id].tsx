import { Redirect, useLocalSearchParams } from 'expo-router';

/** baydar.tech/a/<id>: the link inside an animal's printed QR label. Opens the animal's record. */
export default function AnimalLink() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={{ pathname: '/herd/[id]', params: { id: id ?? '' } }} />;
}
