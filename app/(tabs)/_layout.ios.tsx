import React from 'react';
import { NativeTabs, Icon, Label } from 'expo-router/unstable-native-tabs';
import { useLanguage } from '@/contexts/LanguageContext';

export default function TabLayout() {
  const { t } = useLanguage();
  return (
    <NativeTabs>
      <NativeTabs.Trigger key="home" name="(home)">
        <Icon sf="house.fill" />
        <Label>{t('home')}</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger key="notifications" name="notifications">
        <Icon sf="bell.fill" />
        <Label>{t('notifications')}</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger key="profile" name="profile">
        <Icon sf="person.fill" />
        <Label>{t('profile')}</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger key="rewards" name="rewards">
        <Icon sf="gift.fill" />
        <Label>{t('rewardsTab')}</Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
