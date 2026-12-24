import { GmailIcon } from './icon';
import type { AppManifest } from '@/os/types/manifest';

export const manifest: AppManifest = {
  id: 'gmail', packageName: 'com.google.android.gm', displayName: 'Gmail', displayNameEn: 'Gmail',
  aliases: ['Gmail', '谷歌邮箱', 'Google Mail'], version: '1.0.0', versionCode: 1, type: 'plugin',
  icon: GmailIcon, iconBackground: '#ffffff', iconForeground: '#ea4335', designViewportWidth: 360,
  theme: { colors: { primary: '#0b57d0', primaryDark: '#0842a0', background: '#fff',
    surface: '#fff', textPrimary: '#202124', textSecondary: '#5f6368', border: '#dadce0',
    statusBarForeground: 'dark', navigationBarForeground: 'dark' } },
  intentFilters: [],
};
