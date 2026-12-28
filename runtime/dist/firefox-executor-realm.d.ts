type Bridge = (options: {
    request: string;
    respond?: (response: string) => void;
}) => string;
interface RealmController {
    begin(metadata: string): void;
    release(): void;
    serialize(value: unknown): string;
}
declare global {
    var __createFirefoxExecutorRealm: ((bridge: Bridge) => RealmController) | undefined;
}
export {};
//# sourceMappingURL=firefox-executor-realm.d.ts.map