declare module "electron" {
  export interface WebPreferences {
    preload?: string;
    contextIsolation?: boolean;
    nodeIntegration?: boolean;
    sandbox?: boolean;
    webSecurity?: boolean;
    allowRunningInsecureContent?: boolean;
    navigateOnDragDrop?: boolean;
    spellcheck?: boolean;
  }

  export interface BrowserWindowConstructorOptions {
    width?: number;
    height?: number;
    minWidth?: number;
    minHeight?: number;
    title?: string;
    backgroundColor?: string;
    show?: boolean;
    icon?: string;
    webPreferences?: WebPreferences;
  }

  export interface WebContents {
    setWindowOpenHandler(handler: (details: { url: string }) => { action: "allow" | "deny" }): void;
    on(event: "will-navigate", listener: (event: { preventDefault(): void }, url: string) => void): void;
    on(event: "did-fail-load", listener: () => void): void;
  }

  export class BrowserWindow {
    constructor(options: BrowserWindowConstructorOptions);
    webContents: WebContents;
    loadURL(url: string): Promise<void>;
    loadFile(filePath: string, options?: { query?: Record<string, string> }): Promise<void>;
    show(): void;
    focus(): void;
    isFocused(): boolean;
    isMinimized(): boolean;
    restore(): void;
    on(event: string, listener: (...args: unknown[]) => void): void;
  }

  export class Tray {
    constructor(image: string);
    setToolTip(toolTip: string): void;
    setContextMenu(menu: unknown): void;
    on(event: string, listener: () => void): void;
    destroy(): void;
  }

  export class Notification {
    constructor(options: { title: string; body: string });
    on(event: "click", listener: () => void): void;
    show(): void;
  }

  export const Menu: {
    buildFromTemplate(template: Array<{ label?: string; type?: string; click?: () => void }>): unknown;
  };

  export const app: {
    requestSingleInstanceLock(): boolean;
    quit(): void;
    whenReady(): Promise<void>;
    getPath(name: "userData"): string;
    setBadgeCount?(count: number): boolean;
    dock?: { setBadge(text: string): void };
    on(event: string, listener: (...args: unknown[]) => void): void;
  };

  export const dialog: {
    showOpenDialog(
      window: BrowserWindow | undefined,
      options: { title?: string; properties?: string[] },
    ): Promise<{ canceled: boolean; filePaths: string[] }>;
  };

  export const shell: {
    openExternal(url: string): Promise<void>;
  };

  export const ipcMain: {
    handle(channel: string, listener: (event: unknown, ...args: unknown[]) => unknown): void;
  };

  export const ipcRenderer: {
    invoke(channel: string, ...args: unknown[]): Promise<unknown>;
  };

  export const contextBridge: {
    exposeInMainWorld(apiKey: string, api: unknown): void;
  };

  export const safeStorage: {
    isEncryptionAvailable(): boolean;
    encryptString(plainText: string): Buffer;
    decryptString(encrypted: Buffer): string;
  };
}
