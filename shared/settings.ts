export const defaultSettings = {
  enable: true,
  run: 'onType' as 'onType' | 'onSave',
  configFile: '',
  rulesdir: [] as string[],
};

export type GplintSettings = typeof defaultSettings;
