import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { IconSymbol } from "@/components/IconSymbol";
import { useLanguage } from "@/contexts/LanguageContext";
import { borderColor } from "@/constants/Colors";

const SECTION_KEYS = [
  { title: 'privacy_s1_title', body: 'privacy_s1_body' },
  { title: 'privacy_s2_title', body: 'privacy_s2_body' },
  { title: 'privacy_s3_title', body: 'privacy_s3_body' },
  { title: 'privacy_s4_title', body: 'privacy_s4_body' },
  { title: 'privacy_s5_title', body: 'privacy_s5_body' },
  { title: 'privacy_s6_title', body: 'privacy_s6_body' },
  { title: 'privacy_s7_title', body: 'privacy_s7_body' },
  { title: 'privacy_s8_title', body: 'privacy_s8_body' },
  { title: 'privacy_s9_title', body: 'privacy_s9_body' },
  { title: 'privacy_s10_title', body: 'privacy_s10_body' },
  { title: 'privacy_s11_title', body: 'privacy_s11_body' },
  { title: 'privacy_s12_title', body: 'privacy_s12_body' },
] as const;

export default function PrivacyScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { t } = useLanguage();

  const pageContent = content[language as keyof typeof content] ?? content['en'];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: borderColor }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => {
            console.log("[PrivacyScreen] Back button pressed");
            router.back();
          }}
        >
          <IconSymbol
            ios_icon_name="chevron.left"
            android_material_icon_name="arrow-back"
            size={24}
            color={colors.primary ?? "#0a7ea4"}
          />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>
          {pageTitle}
        </Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.lastUpdated, { color: colors.text + "80" }]}>
          {lastUpdated}
        </Text>

        {SECTION_KEYS.map((keys, index) => {
          const sectionTitle = t(keys.title);
          const sectionBody = t(keys.body);
          const isLast = index === SECTION_KEYS.length - 1;
          return (
            <View key={index}>
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  {sectionTitle}
                </Text>
                <Text style={[styles.sectionBody, { color: colors.text + "CC" }]}>
                  {sectionBody}
                </Text>
              </View>
              {!isLast && (
                <View style={[styles.divider, { backgroundColor: borderColor }]} />
              )}
            </View>
          );
        })}

        <View style={styles.footer} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backButton: {
    padding: 8,
    marginLeft: -8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "600",
    flex: 1,
    textAlign: "center",
  },
  placeholder: {
    width: 40,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  lastUpdated: {
    fontSize: 13,
    fontStyle: "italic",
    marginBottom: 24,
    textAlign: "center",
  },
  section: {
    paddingVertical: 20,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    marginBottom: 10,
    letterSpacing: -0.2,
  },
  sectionBody: {
    fontSize: 15,
    lineHeight: 24,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 0,
  },
  footer: {
    height: 40,
  },
});
