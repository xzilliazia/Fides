import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS, SIZES } from "../constants/theme";

interface InfoScreenProps {
  title: string;
  description: string;
  details: string;
}

export default function InfoScreen({
  title,
  description,
  details,
}: InfoScreenProps) {
  const router = useRouter();
  const [showDetails, setShowDetails] = useState(true);

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={styles.content}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Kembali"
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace("/");
          }}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.primary} />
          <Text style={styles.backText}>Kembali</Text>
        </TouchableOpacity>

        <Text style={styles.title}>{title}</Text>
        <Text style={styles.description}>{description}</Text>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ expanded: showDetails }}
          onPress={() => setShowDetails((visible) => !visible)}
          style={styles.detailsToggle}
        >
          <Text style={styles.detailsToggleText}>
            {showDetails ? "Sembunyikan detail" : "Lihat detail"}
          </Text>
          <Ionicons
            name={showDetails ? "chevron-up" : "chevron-down"}
            size={18}
            color={COLORS.primary}
          />
        </TouchableOpacity>

        {showDetails && <Text style={styles.details}>{details}</Text>}

      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    width: "92%",
    maxWidth: 560,
    alignSelf: "center",
    marginTop: 32,
    padding: 24,
    backgroundColor: COLORS.card,
    borderRadius: SIZES.cardRadius,
  },
  backButton: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    marginBottom: 32,
  },
  backText: {
    marginLeft: 8,
    color: COLORS.primary,
    fontSize: 16,
    fontWeight: "600",
  },
  title: {
    marginBottom: 12,
    color: COLORS.textPrimary,
    fontSize: 24,
    fontWeight: "bold",
  },
  description: {
    color: COLORS.textSecondary,
    fontSize: 16,
    lineHeight: 24,
  },
  detailsToggle: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    marginTop: 24,
  },
  detailsToggleText: {
    marginRight: 8,
    color: COLORS.primary,
    fontSize: 15,
    fontWeight: "600",
  },
  details: {
    marginTop: 12,
    color: COLORS.textSecondary,
    fontSize: 15,
    lineHeight: 24,
  },
});
