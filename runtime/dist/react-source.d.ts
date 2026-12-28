import type { Locator, ElementHandle } from '@xmorse/playwright-core';
import type { ICDPSession } from './cdp-session.js';
export interface ReactSourceLocation {
    fileName: string | null;
    lineNumber: number | null;
    columnNumber: number | null;
    componentName: string | null;
}
export type ReactSerializedProp = string | number | boolean | null | ReactSerializedProp[] | {
    [key: string]: ReactSerializedProp;
};
export interface ReactComponentHierarchyItem {
    componentName: string | null;
    source: Omit<ReactSourceLocation, 'componentName'> | null;
    props: ReactSerializedProp;
}
export interface ReactComponentInfo {
    componentName: string | null;
    source: Omit<ReactSourceLocation, 'componentName'> | null;
    hierarchy: ReactComponentHierarchyItem[];
    props: ReactSerializedProp;
}
type ReactInspectableValue = string | number | boolean | bigint | symbol | null | undefined | object | ((...args: never[]) => ReactInspectableValue);
type BrowserElement = object;
interface BippySourceFrame {
    fileName?: string | null;
    lineNumber?: number | null;
    columnNumber?: number | null;
    functionName?: string | null;
}
interface BippyFiber {
    return?: BippyFiber | null;
    type?: ReactInspectableValue;
    memoizedProps?: ReactInspectableValue;
}
interface BippyRuntime {
    getFiberFromHostInstance(el: BrowserElement): BippyFiber | null;
    getSource(fiber: BippyFiber): Promise<BippySourceFrame | null>;
    getOwnerStack(fiber: BippyFiber): Promise<BippySourceFrame[]>;
    getDisplayName(type: ReactInspectableValue): string | null;
    isCompositeFiber(fiber: BippyFiber): boolean;
    normalizeFileName(fileName: string): string;
    isSourceFile(fileName: string): boolean;
}
declare global {
    var __bippy: BippyRuntime | undefined;
}
export declare function getReactSource({ locator, cdp: cdpSession, }: {
    locator: Locator | ElementHandle;
    cdp: ICDPSession;
}): Promise<ReactSourceLocation | null>;
export declare function getReactComponentInfo({ locator, cdp: cdpSession, }: {
    locator: Locator | ElementHandle;
    cdp: ICDPSession;
}): Promise<ReactComponentInfo | null>;
export {};
//# sourceMappingURL=react-source.d.ts.map