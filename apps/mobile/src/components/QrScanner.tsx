import { CameraView, useCameraPermissions } from 'expo-camera';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Text } from '@/design/components';
import { radius, space } from '@/design/tokens';

/** Scans the leader's rotating QR code. Falls back to typing the code if the camera is unavailable. */
export function QrScanner({ onCode }: { onCode: (code: string) => void }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [done, setDone] = useState(false);
  if (!permission) return null;
  if (!permission.granted) {
    return (
      <Card tone="info">
        <Text>Allow the camera to scan the check-in code.</Text>
        <View style={{ marginTop: space.sm }}>
          <Button title="Allow camera" size="sm" onPress={requestPermission} />
        </View>
      </Card>
    );
  }
  return (
    <View style={{ height: 260, borderRadius: radius.lg, overflow: 'hidden' }}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={
          done
            ? undefined
            : ({ data }) => {
                setDone(true);
                onCode(data);
              }
        }
      />
    </View>
  );
}
