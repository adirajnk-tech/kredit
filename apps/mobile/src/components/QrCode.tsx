import QRCode from 'qrcode';
import { useMemo } from 'react';
import Svg, { Rect } from 'react-native-svg';
import { color } from '@/design/tokens';

/** Renders a QR code from text with no network or native module (qrcode builds the matrix). */
export function QrCode({ value, size = 220 }: { value: string; size?: number }) {
  const matrix = useMemo(
    () => QRCode.create(value, { errorCorrectionLevel: 'M' }).modules,
    [value],
  );
  const n = matrix.size;
  const quiet = 2;
  const cell = size / (n + quiet * 2);
  const rects = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (matrix.get(x, y)) {
        rects.push(
          <Rect
            key={`${x}-${y}`}
            x={(x + quiet) * cell}
            y={(y + quiet) * cell}
            width={cell + 0.2}
            height={cell + 0.2}
            fill={color.ink}
          />,
        );
      }
    }
  }
  return (
    <Svg width={size} height={size} accessibilityLabel="Check-in QR code">
      <Rect x={0} y={0} width={size} height={size} fill={color.white} />
      {rects}
    </Svg>
  );
}
