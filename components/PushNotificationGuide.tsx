
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking, Platform } from 'react-native';
import { IconSymbol } from './IconSymbol';
import { useTheme } from '@react-navigation/native';

interface PushNotificationGuideProps {
  onClose: () => void;
}

export function PushNotificationGuide({ onClose }: PushNotificationGuideProps) {
  const { colors } = useTheme();

  const openSettings = () => {
    if (Platform.OS === 'ios') {
      Linking.openURL('app-settings:');
    } else if (Platform.OS === 'android') {
      Linking.openSettings();
    }
  };

  const instructionsTitle = "Comment activer les notifications push";
  const step1Text = "1. Fermez et relancez l'application";
  const step2Text = "2. Autorisez les notifications quand demandé";
  const step3Text = "3. Si déjà refusé, allez dans les paramètres";
  
  const iosInstructionsTitle = "Sur iOS:";
  const iosStep1 = "• Réglages > Notifications";
  const iosStep2 = "• Trouvez VehiSecure";
  const iosStep3 = "• Activez 'Autoriser les notifications'";
  
  const androidInstructionsTitle = "Sur Android:";
  const androidStep1 = "• Paramètres > Applications";
  const androidStep2 = "• Trouvez VehiSecure";
  const androidStep3 = "• Activez les notifications";
  
  const importantTitle = "Important:";
  const importantText = "Les notifications push ne fonctionnent que sur des appareils physiques (pas sur simulateur/émulateur).";
  
  const benefitsTitle = "Pourquoi activer les notifications?";
  const benefit1 = "• Soyez alerté si votre véhicule est retrouvé";
  const benefit2 = "• Recevez les validations de documents";
  const benefit3 = "• Notifications de tentatives d'enregistrement";
  const benefit4 = "• Alertes pour vos amis";

  return (
    <View style={[styles.container, { backgroundColor: colors.card }]}>
      <View style={styles.header}>
        <IconSymbol 
          ios_icon_name="bell.fill" 
          android_material_icon_name="notifications" 
          size={32} 
          color={colors.primary} 
        />
        <Text style={[styles.title, { color: colors.text }]}>
          {instructionsTitle}
        </Text>
      </View>

      <View style={styles.content}>
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {benefitsTitle}
          </Text>
          <Text style={[styles.bulletPoint, { color: colors.text }]}>
            {benefit1}
          </Text>
          <Text style={[styles.bulletPoint, { color: colors.text }]}>
            {benefit2}
          </Text>
          <Text style={[styles.bulletPoint, { color: colors.text }]}>
            {benefit3}
          </Text>
          <Text style={[styles.bulletPoint, { color: colors.text }]}>
            {benefit4}
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {instructionsTitle}
          </Text>
          <Text style={[styles.step, { color: colors.text }]}>
            {step1Text}
          </Text>
          <Text style={[styles.step, { color: colors.text }]}>
            {step2Text}
          </Text>
          <Text style={[styles.step, { color: colors.text }]}>
            {step3Text}
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {iosInstructionsTitle}
          </Text>
          <Text style={[styles.bulletPoint, { color: colors.text }]}>
            {iosStep1}
          </Text>
          <Text style={[styles.bulletPoint, { color: colors.text }]}>
            {iosStep2}
          </Text>
          <Text style={[styles.bulletPoint, { color: colors.text }]}>
            {iosStep3}
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {androidInstructionsTitle}
          </Text>
          <Text style={[styles.bulletPoint, { color: colors.text }]}>
            {androidStep1}
          </Text>
          <Text style={[styles.bulletPoint, { color: colors.text }]}>
            {androidStep2}
          </Text>
          <Text style={[styles.bulletPoint, { color: colors.text }]}>
            {androidStep3}
          </Text>
        </View>

        <View style={[styles.warningBox, { backgroundColor: colors.notification }]}>
          <IconSymbol 
            ios_icon_name="exclamationmark.triangle.fill" 
            android_material_icon_name="warning" 
            size={20} 
            color="#FF9500" 
          />
          <View style={styles.warningTextContainer}>
            <Text style={[styles.warningTitle, { color: colors.text }]}>
              {importantTitle}
            </Text>
            <Text style={[styles.warningText, { color: colors.text }]}>
              {importantText}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.buttons}>
        <TouchableOpacity
          style={[styles.button, styles.settingsButton, { backgroundColor: colors.primary }]}
          onPress={openSettings}
        >
          <IconSymbol 
            ios_icon_name="gear" 
            android_material_icon_name="settings" 
            size={20} 
            color="#FFFFFF" 
          />
          <Text style={styles.buttonText}>
            Ouvrir les paramètres
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, styles.closeButton, { borderColor: colors.border }]}
          onPress={onClose}
        >
          <Text style={[styles.closeButtonText, { color: colors.text }]}>
            Fermer
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    padding: 24,
    maxWidth: 500,
    width: '90%',
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    marginTop: 12,
    textAlign: 'center',
  },
  content: {
    marginBottom: 24,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  step: {
    fontSize: 14,
    marginBottom: 6,
    paddingLeft: 8,
  },
  bulletPoint: {
    fontSize: 14,
    marginBottom: 4,
    paddingLeft: 8,
  },
  warningBox: {
    flexDirection: 'row',
    padding: 12,
    borderRadius: 8,
    marginTop: 12,
  },
  warningTextContainer: {
    flex: 1,
    marginLeft: 12,
  },
  warningTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 4,
  },
  warningText: {
    fontSize: 13,
  },
  buttons: {
    gap: 12,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 12,
    gap: 8,
  },
  settingsButton: {
    // backgroundColor set dynamically
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  closeButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
  },
  closeButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
