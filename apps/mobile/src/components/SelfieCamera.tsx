import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Text } from '@/design/components';
import { radius, space } from '@/design/tokens';

/**
 * Takes a live photo with the front camera. There is no gallery option on purpose: a live
 * selfie is much harder to fake than an old photo.
 */
export function SelfieCamera({
  onPhoto,
  facing = 'front',
}: {
  onPhoto: (uri: string) => Promise<void> | void;
  /** `back` is used to photograph a certificate. */
  facing?: 'front' | 'back';
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  if (!permission) return null;
  if (!permission.granted) {
    return (
      <Card tone="info">
        <Text>Allow the camera to take a selfie. It is only used for this check.</Text>
        <View style={{ marginTop: space.sm }}>
          <Button title="Allow camera" size="sm" onPress={requestPermission} />
        </View>
      </Card>
    );
  }
  const capture = async () => {
    const photo = await camera.current?.takePictureAsync({ quality: 0.6 });
    if (photo?.uri) await onPhoto(photo.uri);
  };
  return (
    <View style={{ gap: space.sm }}>
      <View
        style={{
          height: 320,
          borderRadius: radius.lg,
          overflow: 'hidden',
          backgroundColor: '#000',
        }}
      >
        <CameraView
          ref={camera}
          style={{ flex: 1 }}
          facing={facing}
          onCameraReady={() => setReady(true)}
        />
      </View>
      <Text variant="small" tone="soft" center>
        {facing === 'front'
          ? 'Face the camera in good light. No cap or sunglasses.'
          : 'Lay the certificate flat in good light so every word is readable.'}
      </Text>
      <Button
        title={facing === 'front' ? 'Take selfie' : 'Take photo'}
        icon="📸"
        onPress={capture}
        disabled={!ready}
      />
    </View>
  );
}
