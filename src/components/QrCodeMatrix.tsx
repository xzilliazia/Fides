import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { COLORS } from "../constants/theme";
import { buildQrMatrix } from "../services/qrLabels";

const DEFAULT_QR_SIZE = 128;
const QUIET_ZONE_PADDING = 8;
const DARK_CELL_COLOR = "#101827";
const LIGHT_CELL_COLOR = "#FFFFFF";

export interface QrCodeMatrixProps {
  value: string;
  size?: number;
}

/**
 * Renders a scannable QR code using a pure React Native View grid.
 */
export default function QrCodeMatrix({
  value,
  size = DEFAULT_QR_SIZE,
}: QrCodeMatrixProps) {
  const matrix = useMemo(() => buildQrMatrix(value), [value]);
  const cellSize = size / matrix.size;
  const rows = useMemo(
    () => Array.from({ length: matrix.size }, (_, index) => index),
    [matrix.size],
  );

  return (
    <View
      style={styles.frame}
      accessibilityRole="image"
      accessibilityLabel={`Kode QR ${value}`}
    >
      <View style={{ width: size, height: size, backgroundColor: LIGHT_CELL_COLOR }}>
        {rows.map((rowIndex) => (
          <View key={rowIndex} style={[styles.row, { height: cellSize }]}>
            {rows.map((colIndex) => {
              const isDark = matrix.modules[rowIndex * matrix.size + colIndex];
              return (
                <View
                  key={colIndex}
                  style={{
                    width: cellSize,
                    height: cellSize,
                    backgroundColor: isDark ? DARK_CELL_COLOR : LIGHT_CELL_COLOR,
                  }}
                />
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    padding: QUIET_ZONE_PADDING,
    backgroundColor: LIGHT_CELL_COLOR,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignSelf: "flex-start",
  },
  row: {
    flexDirection: "row",
  },
});
