import type { LocaleCode } from '../types/editor';

export interface TranslationBundle {
  menu: {
    file: string;
    edit: string;
    image: string;
    layer: string;
    type: string;
    select: string;
    filter: string;
    view: string;
    window: string;
    help: string;
  };
  actions: {
    newDoc: string;
    openFile: string;
    saveCloud: string;
    saveOffline: string;
    exportAs: string;
    exportPsd: string;
    shareSocial: string;
    undo: string;
    redo: string;
    shortcuts: string;
    preferences: string;
    customizeToolbar: string;
    signIn: string;
    cloudProjects: string;
    collaborate: string;
    installApp: string;
  };
  panels: {
    color: string;
    swatches: string;
    gradients: string;
    navigator: string;
    properties: string;
    brushSettings: string;
    histogram: string;
    layers: string;
    channels: string;
    paths: string;
    history: string;
    collaborators: string;
  };
  common: {
    opacity: string;
    fill: string;
    size: string;
    hardness: string;
    flow: string;
    smoothing: string;
    blendMode: string;
    apply: string;
    cancel: string;
    reset: string;
    close: string;
    search: string;
    offline: string;
    online: string;
    synced: string;
  };
}

export const LOCALE_LABELS: Record<LocaleCode, string> = {
  en: 'English',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  ja: '日本語',
  zh: '中文',
};

export const TRANSLATIONS: Record<LocaleCode, TranslationBundle> = {
  en: {
    menu: { file: 'File', edit: 'Edit', image: 'Image', layer: 'Layer', type: 'Type', select: 'Select', filter: 'Filter', view: 'View', window: 'Window', help: 'Help' },
    actions: {
      newDoc: 'New...',
      openFile: 'Open Image / PSD...',
      saveCloud: 'Save to Cloud',
      saveOffline: 'Save Offline Copy',
      exportAs: 'Export As...',
      exportPsd: 'Save As PSD (.psd)',
      shareSocial: 'Share to Social Media...',
      undo: 'Undo',
      redo: 'Redo',
      shortcuts: 'Keyboard Shortcuts...',
      preferences: 'Preferences...',
      customizeToolbar: 'Customize Toolbar...',
      signIn: 'Account',
      cloudProjects: 'Cloud Documents',
      collaborate: 'Share & Live Collab',
      installApp: 'Install App',
    },
    panels: {
      color: 'Color',
      swatches: 'Swatches',
      gradients: 'Gradients',
      navigator: 'Navigator',
      properties: 'Properties',
      brushSettings: 'Brush Settings',
      histogram: 'Histogram',
      layers: 'Layers',
      channels: 'Channels',
      paths: 'Paths',
      history: 'History',
      collaborators: 'Collab',
    },
    common: {
      opacity: 'Opacity',
      fill: 'Fill',
      size: 'Size',
      hardness: 'Hardness',
      flow: 'Flow',
      smoothing: 'Smoothing',
      blendMode: 'Blend Mode',
      apply: 'Apply',
      cancel: 'Cancel',
      reset: 'Reset',
      close: 'Close',
      search: 'Search',
      offline: 'Offline',
      online: 'Online',
      synced: 'Cloud Synced',
    },
  },
  es: {
    menu: { file: 'Archivo', edit: 'Edición', image: 'Imagen', layer: 'Capa', type: 'Texto', select: 'Selección', filter: 'Filtro', view: 'Vista', window: 'Ventana', help: 'Ayuda' },
    actions: {
      newDoc: 'Nuevo...',
      openFile: 'Abrir imagen / PSD...',
      saveCloud: 'Guardar en la nube',
      saveOffline: 'Guardar sin conexión',
      exportAs: 'Exportar como...',
      exportPsd: 'Guardar como PSD (.psd)',
      shareSocial: 'Compartir en redes...',
      undo: 'Deshacer',
      redo: 'Rehacer',
      shortcuts: 'Atajos de teclado...',
      preferences: 'Preferencias...',
      customizeToolbar: 'Personalizar barra...',
      signIn: 'Cuenta',
      cloudProjects: 'Documentos en la nube',
      collaborate: 'Colaborar en vivo',
      installApp: 'Instalar App',
    },
    panels: {
      color: 'Color',
      swatches: 'Muestras',
      gradients: 'Degradados',
      navigator: 'Navegador',
      properties: 'Propiedades',
      brushSettings: 'Ajustes de pincel',
      histogram: 'Histograma',
      layers: 'Capas',
      channels: 'Canales',
      paths: 'Trazados',
      history: 'Historia',
      collaborators: 'Colaboradores',
    },
    common: {
      opacity: 'Opacidad',
      fill: 'Relleno',
      size: 'Tamaño',
      hardness: 'Dureza',
      flow: 'Flujo',
      smoothing: 'Suavizado',
      blendMode: 'Modo de fusión',
      apply: 'Aplicar',
      cancel: 'Cancelar',
      reset: 'Restablecer',
      close: 'Cerrar',
      search: 'Buscar',
      offline: 'Sin conexión',
      online: 'En línea',
      synced: 'Sincronizado',
    },
  },
  fr: {
    menu: { file: 'Fichier', edit: 'Édition', image: 'Image', layer: 'Calque', type: 'Texte', select: 'Sélection', filter: 'Filtre', view: 'Affichage', window: 'Fenêtre', help: 'Aide' },
    actions: {
      newDoc: 'Nouveau...',
      openFile: 'Ouvrir image / PSD...',
      saveCloud: 'Enregistrer dans le cloud',
      saveOffline: 'Copie hors ligne',
      exportAs: 'Exporter sous...',
      exportPsd: 'Enregistrer en PSD (.psd)',
      shareSocial: 'Partager sur réseaux...',
      undo: 'Annuler',
      redo: 'Rétablir',
      shortcuts: 'Raccourcis clavier...',
      preferences: 'Préférences...',
      customizeToolbar: 'Personnaliser les outils...',
      signIn: 'Compte',
      cloudProjects: 'Documents cloud',
      collaborate: 'Partager & Collab',
      installApp: 'Installer',
    },
    panels: {
      color: 'Couleur',
      swatches: 'Nuancier',
      gradients: 'Dégradés',
      navigator: 'Navigation',
      properties: 'Propriétés',
      brushSettings: 'Paramètres de pinceau',
      histogram: 'Histogramme',
      layers: 'Calques',
      channels: 'Couches',
      paths: 'Tracés',
      history: 'Historique',
      collaborators: 'Collaboration',
    },
    common: {
      opacity: 'Opacité',
      fill: 'Fond',
      size: 'Épaisseur',
      hardness: 'Dureté',
      flow: 'Flux',
      smoothing: 'Lissage',
      blendMode: 'Mode de fusion',
      apply: 'Appliquer',
      cancel: 'Annuler',
      reset: 'Réinitialiser',
      close: 'Fermer',
      search: 'Rechercher',
      offline: 'Hors ligne',
      online: 'En ligne',
      synced: 'Synchronisé',
    },
  },
  de: {
    menu: { file: 'Datei', edit: 'Bearbeiten', image: 'Bild', layer: 'Ebene', type: 'Schrift', select: 'Auswahl', filter: 'Filter', view: 'Ansicht', window: 'Fenster', help: 'Hilfe' },
    actions: {
      newDoc: 'Neu...',
      openFile: 'Bild / PSD öffnen...',
      saveCloud: 'In Cloud speichern',
      saveOffline: 'Offline speichern',
      exportAs: 'Exportieren als...',
      exportPsd: 'Als PSD speichern (.psd)',
      shareSocial: 'Auf Social Media teilen...',
      undo: 'Rückgängig',
      redo: 'Wiederholen',
      shortcuts: 'Tastaturbefehle...',
      preferences: 'Voreinstellungen...',
      customizeToolbar: 'Symbolleiste anpassen...',
      signIn: 'Konto',
      cloudProjects: 'Cloud-Dokumente',
      collaborate: 'Live-Zusammenarbeit',
      installApp: 'App installieren',
    },
    panels: {
      color: 'Farbe',
      swatches: 'Farbfelder',
      gradients: 'Verläufe',
      navigator: 'Navigator',
      properties: 'Eigenschaften',
      brushSettings: 'Pinseleinstellungen',
      histogram: 'Histogramm',
      layers: 'Ebenen',
      channels: 'Kanäle',
      paths: 'Pfade',
      history: 'Protokoll',
      collaborators: 'Team',
    },
    common: {
      opacity: 'Deckkraft',
      fill: 'Fläche',
      size: 'Größe',
      hardness: 'Härte',
      flow: 'Fluss',
      smoothing: 'Glättung',
      blendMode: 'Mischmodus',
      apply: 'Anwenden',
      cancel: 'Abbrechen',
      reset: 'Zurücksetzen',
      close: 'Schließen',
      search: 'Suchen',
      offline: 'Offline',
      online: 'Online',
      synced: 'Synchronisiert',
    },
  },
  ja: {
    menu: { file: 'ファイル', edit: '編集', image: 'イメージ', layer: 'レイヤー', type: '書式', select: '選択範囲', filter: 'フィルター', view: '表示', window: 'ウィンドウ', help: 'ヘルプ' },
    actions: {
      newDoc: '新規...',
      openFile: '画像 / PSD を開く...',
      saveCloud: 'クラウドに保存',
      saveOffline: 'オフライン保存',
      exportAs: '書き出し形式...',
      exportPsd: 'PSD形式で保存 (.psd)',
      shareSocial: 'SNSへ共有...',
      undo: '取り消し',
      redo: 'やり直し',
      shortcuts: 'キーボードショートカット...',
      preferences: '環境設定...',
      customizeToolbar: 'ツールバーを編集...',
      signIn: 'アカウント',
      cloudProjects: 'クラウドドキュメント',
      collaborate: '共同編集',
      installApp: 'アプリをインストール',
    },
    panels: {
      color: 'カラー',
      swatches: 'スウォッチ',
      gradients: 'グラデーション',
      navigator: 'ナビゲーター',
      properties: 'プロパティ',
      brushSettings: 'ブラシ設定',
      histogram: 'ヒストグラム',
      layers: 'レイヤー',
      channels: 'チャンネル',
      paths: 'パス',
      history: 'ヒストリー',
      collaborators: '共同編集',
    },
    common: {
      opacity: '不透明度',
      fill: '塗り',
      size: 'サイズ',
      hardness: '硬さ',
      flow: '流量',
      smoothing: '滑らかさ',
      blendMode: '描画モード',
      apply: '適用',
      cancel: 'キャンセル',
      reset: 'リセット',
      close: '閉じる',
      search: '検索',
      offline: 'オフライン',
      online: 'オンライン',
      synced: '同期済み',
    },
  },
  zh: {
    menu: { file: '文件', edit: '编辑', image: '图像', layer: '图层', type: '文字', select: '选择', filter: '滤镜', view: '视图', window: '窗口', help: '帮助' },
    actions: {
      newDoc: '新建...',
      openFile: '打开图像 / PSD...',
      saveCloud: '保存到云端',
      saveOffline: '离线保存',
      exportAs: '导出为...',
      exportPsd: '另存为 PSD (.psd)',
      shareSocial: '分享至社交媒体...',
      undo: '撤销',
      redo: '重做',
      shortcuts: '键盘快捷键...',
      preferences: '首选项...',
      customizeToolbar: '自定义工具栏...',
      signIn: '账户',
      cloudProjects: '云文档',
      collaborate: '实时协作',
      installApp: '安装应用',
    },
    panels: {
      color: '颜色',
      swatches: '色板',
      gradients: '渐变',
      navigator: '导航器',
      properties: '属性',
      brushSettings: '画笔设置',
      histogram: '直方图',
      layers: '图层',
      channels: '通道',
      paths: '路径',
      history: '历史记录',
      collaborators: '协作者',
    },
    common: {
      opacity: '不透明度',
      fill: '填充',
      size: '大小',
      hardness: '硬度',
      flow: '流量',
      smoothing: '平滑',
      blendMode: '混合模式',
      apply: '应用',
      cancel: '取消',
      reset: '重置',
      close: '关闭',
      search: '搜索',
      offline: '离线',
      online: '在线',
      synced: '已同步',
    },
  },
};

export function getTranslations(locale: LocaleCode): TranslationBundle {
  return TRANSLATIONS[locale] || TRANSLATIONS.en;
}
