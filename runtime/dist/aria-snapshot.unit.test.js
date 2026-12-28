import { describe, expect, it } from 'vitest';
import { buildRawSnapshotTree, buildDomIndex, buildSnapshotLines, describeScopeCapture, describeScopeResolution, filterFullSnapshotTree, filterInteractiveSnapshotTree, finalizeSnapshotOutput, } from './aria-snapshot.js';
const roleValue = (value) => {
    return { type: 'role', value };
};
const nameValue = (value) => {
    return { type: 'string', value };
};
function domNode({ nodeId, parentId, backendNodeId, nodeType, nodeName, attributes, shadowRootType, shadowRoots, }) {
    return {
        nodeId: nodeId,
        ...(parentId === undefined ? {} : { parentId: parentId }),
        backendNodeId: backendNodeId,
        nodeType,
        nodeName,
        localName: nodeType === 1 ? nodeName.toLowerCase() : '',
        nodeValue: '',
        ...(attributes ? { attributes } : {}),
        ...(shadowRootType ? { shadowRootType } : {}),
        ...(shadowRoots ? { shadowRoots } : {}),
    };
}
describe('aria-snapshot tree filters', () => {
    it('builds a raw snapshot tree with scope pruning', () => {
        const rootId = '1';
        const mainId = '2';
        const navId = '3';
        const listId = '4';
        const listItemId = '5';
        const linkId = '6';
        const headingId = '7';
        const buttonId = '8';
        const axById = new Map([
            [
                rootId,
                {
                    nodeId: rootId,
                    ignored: false,
                    role: roleValue('rootwebarea'),
                    childIds: [mainId, navId],
                },
            ],
            [
                mainId,
                {
                    nodeId: mainId,
                    ignored: false,
                    role: roleValue('main'),
                    childIds: [headingId, buttonId],
                    backendDOMNodeId: 200,
                },
            ],
            [
                navId,
                {
                    nodeId: navId,
                    ignored: false,
                    role: roleValue('navigation'),
                    childIds: [listId],
                    backendDOMNodeId: 201,
                },
            ],
            [
                listId,
                {
                    nodeId: listId,
                    ignored: false,
                    role: roleValue('list'),
                    childIds: [listItemId],
                    backendDOMNodeId: 202,
                },
            ],
            [
                listItemId,
                {
                    nodeId: listItemId,
                    ignored: false,
                    role: roleValue('listitem'),
                    childIds: [linkId],
                    backendDOMNodeId: 203,
                },
            ],
            [
                linkId,
                {
                    nodeId: linkId,
                    ignored: false,
                    role: roleValue('link'),
                    name: nameValue('Docs'),
                    backendDOMNodeId: 204,
                },
            ],
            [
                headingId,
                {
                    nodeId: headingId,
                    ignored: false,
                    role: roleValue('heading'),
                    name: nameValue('Title'),
                    backendDOMNodeId: 205,
                },
            ],
            [
                buttonId,
                {
                    nodeId: buttonId,
                    ignored: false,
                    role: roleValue('button'),
                    name: nameValue('Submit'),
                    backendDOMNodeId: 206,
                },
            ],
        ]);
        const allowed = new Set([204]);
        const isNodeInScope = (node) => {
            return Boolean(node.backendDOMNodeId && allowed.has(node.backendDOMNodeId));
        };
        const rawTree = buildRawSnapshotTree({ nodeId: rootId, axById, isNodeInScope });
        expect(rawTree).toMatchInlineSnapshot(`
      {
        "backendNodeId": undefined,
        "children": [
          {
            "backendNodeId": 201,
            "children": [
              {
                "backendNodeId": 202,
                "children": [
                  {
                    "backendNodeId": 203,
                    "children": [
                      {
                        "backendNodeId": 204,
                        "children": [],
                        "ignored": false,
                        "name": "Docs",
                        "role": "link",
                      },
                    ],
                    "ignored": false,
                    "name": "",
                    "role": "listitem",
                  },
                ],
                "ignored": false,
                "name": "",
                "role": "list",
              },
            ],
            "ignored": false,
            "name": "",
            "role": "navigation",
          },
        ],
        "ignored": false,
        "name": "",
        "role": "rootwebarea",
      }
    `);
    });
    it('filters interactive-only trees with labels and wrapper hoisting', () => {
        const rawTree = {
            role: 'main',
            name: '',
            ignored: false,
            children: [
                {
                    role: 'navigation',
                    name: '',
                    ignored: false,
                    children: [{ role: 'link', name: 'Home', backendNodeId: 2, children: [] }],
                },
                {
                    role: 'labeltext',
                    name: '',
                    ignored: false,
                    children: [{ role: 'statictext', name: 'Email', ignored: false, children: [] }],
                },
                {
                    role: 'generic',
                    name: '',
                    ignored: false,
                    children: [{ role: 'button', name: 'Save', backendNodeId: 1, children: [] }],
                },
                {
                    role: 'generic',
                    name: 'Wrapper',
                    ignored: false,
                    children: [
                        { role: 'statictext', name: 'Wrapper', ignored: false, children: [] },
                        { role: 'statictext', name: 'Hint', ignored: false, children: [] },
                    ],
                },
                {
                    role: 'generic',
                    name: '',
                    ignored: true,
                    children: [
                        { role: 'button', name: 'Ignored Action', backendNodeId: 3, children: [] },
                    ],
                },
                { role: 'heading', name: 'Settings', ignored: false, children: [] },
            ],
        };
        const domByBackendId = new Map([
            [
                1,
                {
                    nodeId: 10,
                    backendNodeId: 1,
                    nodeName: 'BUTTON',
                    attributes: new Map([['id', 'save-btn']]),
                },
            ],
            [
                2,
                {
                    nodeId: 11,
                    backendNodeId: 2,
                    nodeName: 'A',
                    attributes: new Map([['data-testid', 'nav-home']]),
                },
            ],
            [
                3,
                {
                    nodeId: 12,
                    backendNodeId: 3,
                    nodeName: 'BUTTON',
                    attributes: new Map([['id', 'ignored-action']]),
                },
            ],
        ]);
        let refCounter = 0;
        const createRefForNode = (options) => {
            refCounter += 1;
            return `${options.role}-${options.name}-${refCounter}`;
        };
        const filtered = filterInteractiveSnapshotTree({
            node: rawTree,
            ancestorNames: [],
            labelContext: false,
            domByBackendId,
            createRefForNode,
        });
        expect(filtered).toMatchInlineSnapshot(`
      {
        "names": Set {
          "Home",
          "Email",
          "Save",
          "Ignored Action",
        },
        "nodes": [
          {
            "backendNodeId": undefined,
            "baseLocator": undefined,
            "children": [
              {
                "backendNodeId": undefined,
                "baseLocator": undefined,
                "children": [
                  {
                    "backendNodeId": 2,
                    "baseLocator": "[data-testid="nav-home"]",
                    "children": [],
                    "name": "Home",
                    "ref": "link-Home-1",
                    "role": "link",
                  },
                ],
                "name": "",
                "ref": undefined,
                "role": "navigation",
              },
              {
                "backendNodeId": undefined,
                "baseLocator": undefined,
                "children": [
                  {
                    "children": [],
                    "name": "Email",
                    "role": "text",
                  },
                ],
                "name": "",
                "ref": undefined,
                "role": "labeltext",
              },
              {
                "backendNodeId": 1,
                "baseLocator": "[id="save-btn"]",
                "children": [],
                "name": "Save",
                "ref": "button-Save-2",
                "role": "button",
              },
              {
                "backendNodeId": 3,
                "baseLocator": "[id="ignored-action"]",
                "children": [],
                "indentOffset": 1,
                "name": "Ignored Action",
                "ref": "button-Ignored Action-3",
                "role": "button",
              },
            ],
            "name": "",
            "ref": undefined,
            "role": "main",
          },
        ],
      }
    `);
    });
    it('generates locator output for full snapshot trees', () => {
        const rawTree = {
            role: 'form',
            name: 'Account',
            ignored: false,
            children: [
                { role: 'textbox', name: 'Email', backendNodeId: 2, children: [] },
                {
                    role: 'group',
                    name: '',
                    ignored: false,
                    children: [
                        { role: 'button', name: 'Save', backendNodeId: 3, children: [] },
                        { role: 'button', name: 'Save', backendNodeId: 4, children: [] },
                    ],
                },
            ],
        };
        const domByBackendId = new Map([
            [
                2,
                {
                    nodeId: 20,
                    backendNodeId: 2,
                    nodeName: 'INPUT',
                    attributes: new Map([['data-testid', 'email-input']]),
                },
            ],
            [
                3,
                {
                    nodeId: 21,
                    backendNodeId: 3,
                    nodeName: 'BUTTON',
                    attributes: new Map([['id', 'save-primary']]),
                },
            ],
            [
                4,
                {
                    nodeId: 22,
                    backendNodeId: 4,
                    nodeName: 'BUTTON',
                    attributes: new Map([['id', 'save-secondary']]),
                },
            ],
        ]);
        let refCounter = 0;
        const createRefForNode = () => {
            refCounter += 1;
            return `e${refCounter}`;
        };
        const filtered = filterFullSnapshotTree({
            node: rawTree,
            ancestorNames: [],
            domByBackendId,
            createRefForNode,
        });
        const lines = buildSnapshotLines(filtered.nodes);
        const result = finalizeSnapshotOutput(lines, filtered.nodes, new Map());
        expect(result.snapshot).toMatchInlineSnapshot(`
      "- form "Account":
        - textbox "Email" [data-testid="email-input"]
        - button "Save" [id="save-primary"]
        - button "Save" [id="save-secondary"]"
    `);
        expect(result).toMatchInlineSnapshot(`
      {
        "snapshot": "- form "Account":
        - textbox "Email" [data-testid="email-input"]
        - button "Save" [id="save-primary"]
        - button "Save" [id="save-secondary"]",
        "snapshotLines": [
          {
            "shortRef": undefined,
            "text": "- form "Account":",
          },
          {
            "shortRef": "e1",
            "text": "  - textbox "Email" [data-testid="email-input"]",
          },
          {
            "shortRef": "e2",
            "text": "  - button "Save" [id="save-primary"]",
          },
          {
            "shortRef": "e3",
            "text": "  - button "Save" [id="save-secondary"]",
          },
        ],
        "tree": [
          {
            "backendNodeId": undefined,
            "children": [
              {
                "backendNodeId": 2,
                "children": [],
                "locator": "[data-testid="email-input"]",
                "name": "Email",
                "ref": "e1",
                "role": "textbox",
                "shortRef": "e1",
              },
              {
                "backendNodeId": 3,
                "children": [],
                "locator": "[id="save-primary"]",
                "name": "Save",
                "ref": "e2",
                "role": "button",
                "shortRef": "e2",
              },
              {
                "backendNodeId": 4,
                "children": [],
                "locator": "[id="save-secondary"]",
                "name": "Save",
                "ref": "e3",
                "role": "button",
                "shortRef": "e3",
              },
            ],
            "locator": undefined,
            "name": "Account",
            "ref": undefined,
            "role": "form",
            "shortRef": undefined,
          },
        ],
      }
    `);
    });
    it('drops redundant text and preserves named wrappers in full snapshots', () => {
        const rawTree = {
            role: 'section',
            name: 'Billing',
            ignored: false,
            children: [
                {
                    role: 'generic',
                    name: 'Card',
                    ignored: false,
                    children: [
                        { role: 'statictext', name: 'Card', ignored: false, children: [] },
                        { role: 'statictext', name: 'Card number', ignored: false, children: [] },
                    ],
                },
            ],
        };
        const domByBackendId = new Map();
        const createRefForNode = () => {
            return null;
        };
        const filtered = filterFullSnapshotTree({
            node: rawTree,
            ancestorNames: [],
            domByBackendId,
            createRefForNode,
        });
        expect(filtered).toMatchInlineSnapshot(`
      {
        "names": Set {
          "Card",
          "Billing",
        },
        "nodes": [
          {
            "backendNodeId": undefined,
            "baseLocator": undefined,
            "children": [
              {
                "backendNodeId": undefined,
                "baseLocator": undefined,
                "children": [],
                "name": "Card",
                "ref": undefined,
                "role": "generic",
              },
            ],
            "name": "Billing",
            "ref": undefined,
            "role": "section",
          },
        ],
      }
    `);
    });
    it('respects refFilter in interactive-only snapshots', () => {
        const rawTree = {
            role: 'main',
            name: '',
            ignored: false,
            children: [
                { role: 'button', name: 'Delete', backendNodeId: 5, children: [] },
                { role: 'button', name: 'Save', backendNodeId: 6, children: [] },
            ],
        };
        const domByBackendId = new Map([
            [
                5,
                {
                    nodeId: 30,
                    backendNodeId: 5,
                    nodeName: 'BUTTON',
                    attributes: new Map([['id', 'delete']]),
                },
            ],
            [
                6,
                {
                    nodeId: 31,
                    backendNodeId: 6,
                    nodeName: 'BUTTON',
                    attributes: new Map([['id', 'save']]),
                },
            ],
        ]);
        let refCounter = 0;
        const createRefForNode = () => {
            refCounter += 1;
            return `e${refCounter}`;
        };
        const filtered = filterInteractiveSnapshotTree({
            node: rawTree,
            ancestorNames: [],
            labelContext: false,
            domByBackendId,
            createRefForNode,
            refFilter: ({ name }) => name !== 'Delete',
        });
        expect(filtered).toMatchInlineSnapshot(`
      {
        "names": Set {
          "Save",
        },
        "nodes": [
          {
            "backendNodeId": undefined,
            "baseLocator": undefined,
            "children": [
              {
                "backendNodeId": 6,
                "baseLocator": "[id="save"]",
                "children": [],
                "name": "Save",
                "ref": "e1",
                "role": "button",
              },
            ],
            "name": "",
            "ref": undefined,
            "role": "main",
          },
        ],
      }
    `);
    });
    it('reports a clear error for missing and ambiguous scope selectors', () => {
        expect(describeScopeResolution({ matchCount: 1 })).toEqual({ ok: true });
        expect(describeScopeResolution({ matchCount: 0 })).toEqual({
            ok: false,
            error: 'snapshot scope selector matched no elements; verify the selector or take a full-page snapshot without a locator',
        });
        expect(describeScopeResolution({ matchCount: 3 })).toEqual({
            ok: false,
            error: 'snapshot scope selector matched 3 elements; pass a selector that resolves to exactly one element',
        });
        expect(describeScopeCapture({ nodeId: null })).toEqual({
            ok: false,
            error: 'snapshot scope element disappeared before the accessibility tree was captured',
        });
        expect(describeScopeCapture({ nodeId: 42 })).toEqual({ ok: true, nodeId: 42 });
    });
    it('exposes per-line shortRefs so callers can window refs with the text', () => {
        const rawTree = {
            role: 'main',
            name: '',
            ignored: false,
            children: [
                { role: 'button', name: 'Alpha', backendNodeId: 10, children: [] },
                { role: 'button', name: 'Beta', backendNodeId: 11, children: [] },
            ],
        };
        const domByBackendId = new Map([
            [
                10,
                {
                    nodeId: 40,
                    backendNodeId: 10,
                    nodeName: 'BUTTON',
                    attributes: new Map([['id', 'alpha']]),
                },
            ],
            [
                11,
                {
                    nodeId: 41,
                    backendNodeId: 11,
                    nodeName: 'BUTTON',
                    attributes: new Map([['id', 'beta']]),
                },
            ],
        ]);
        let counter = 0;
        const filtered = filterInteractiveSnapshotTree({
            node: rawTree,
            ancestorNames: [],
            labelContext: false,
            domByBackendId,
            createRefForNode: () => `alpha-beta-${(counter += 1)}`,
        });
        const lines = buildSnapshotLines(filtered.nodes);
        const shortRefMap = new Map([
            ['alpha-beta-1', 'e1'],
            ['alpha-beta-2', 'e2'],
        ]);
        const result = finalizeSnapshotOutput(lines, filtered.nodes, shortRefMap);
        expect(result.snapshotLines).toEqual([
            { text: '- main:', shortRef: undefined },
            { text: '  - button "Alpha" [id="alpha"]', shortRef: 'e1' },
            { text: '  - button "Beta" [id="beta"]', shortRef: 'e2' },
        ]);
    });
    it('gives native summaries an exact structural selector, never role=disclosuretriangle', () => {
        const rawTree = {
            role: 'main',
            name: '',
            ignored: false,
            children: [
                { role: 'disclosuretriangle', name: 'Details', backendNodeId: 50, children: [] },
            ],
        };
        const { domByBackendId } = buildDomIndex([
            domNode({ nodeId: 1, backendNodeId: 101, nodeType: 9, nodeName: '#document' }),
            domNode({ nodeId: 2, parentId: 1, backendNodeId: 102, nodeType: 1, nodeName: 'HTML' }),
            domNode({ nodeId: 3, parentId: 2, backendNodeId: 103, nodeType: 1, nodeName: 'BODY' }),
            domNode({ nodeId: 4, parentId: 3, backendNodeId: 104, nodeType: 1, nodeName: 'DETAILS' }),
            domNode({ nodeId: 5, parentId: 4, backendNodeId: 50, nodeType: 1, nodeName: 'SUMMARY' }),
        ]);
        const filtered = filterInteractiveSnapshotTree({
            node: rawTree,
            ancestorNames: [],
            labelContext: false,
            domByBackendId,
            createRefForNode: () => 'summary-ref',
        });
        const summary = filtered.nodes[0].children[0];
        expect(summary.baseLocator).toBe('html:nth-of-type(1) > body:nth-of-type(1) > details:nth-of-type(1) > summary:nth-of-type(1)');
        expect(summary.baseLocator).not.toContain('disclosuretriangle');
    });
    it('counts hidden summaries through the real DOM rather than AX-visible order', () => {
        const rawTree = {
            role: 'main',
            name: '',
            ignored: false,
            children: [
                { role: 'disclosuretriangle', name: 'First', backendNodeId: 70, children: [] },
                { role: 'disclosuretriangle', name: 'Second', backendNodeId: 71, children: [] },
            ],
        };
        const { domByBackendId } = buildDomIndex([
            domNode({ nodeId: 1, backendNodeId: 101, nodeType: 9, nodeName: '#document' }),
            domNode({ nodeId: 2, parentId: 1, backendNodeId: 102, nodeType: 1, nodeName: 'HTML' }),
            domNode({ nodeId: 3, parentId: 2, backendNodeId: 103, nodeType: 1, nodeName: 'BODY' }),
            domNode({ nodeId: 4, parentId: 3, backendNodeId: 104, nodeType: 1, nodeName: 'DETAILS' }),
            domNode({ nodeId: 5, parentId: 4, backendNodeId: 70, nodeType: 1, nodeName: 'SUMMARY' }),
            domNode({ nodeId: 6, parentId: 3, backendNodeId: 106, nodeType: 1, nodeName: 'DETAILS' }),
            domNode({
                nodeId: 7,
                parentId: 6,
                backendNodeId: 107,
                nodeType: 1,
                nodeName: 'SUMMARY',
                attributes: ['hidden', ''],
            }),
            domNode({ nodeId: 8, parentId: 6, backendNodeId: 71, nodeType: 1, nodeName: 'SUMMARY' }),
        ]);
        const filtered = filterInteractiveSnapshotTree({
            node: rawTree,
            ancestorNames: [],
            labelContext: false,
            domByBackendId,
            createRefForNode: () => 'ref',
        });
        const [first, second] = filtered.nodes[0].children;
        expect(first.baseLocator).toContain('details:nth-of-type(1) > summary:nth-of-type(1)');
        expect(second.baseLocator).toContain('details:nth-of-type(2) > summary:nth-of-type(2)');
    });
    it('builds shadow-scoped selectors and refuses iframe-document selectors', () => {
        const shadow = buildDomIndex([
            domNode({ nodeId: 1, backendNodeId: 201, nodeType: 9, nodeName: '#document' }),
            domNode({ nodeId: 2, parentId: 1, backendNodeId: 202, nodeType: 1, nodeName: 'HTML' }),
            domNode({ nodeId: 3, parentId: 2, backendNodeId: 203, nodeType: 1, nodeName: 'BODY' }),
            domNode({ nodeId: 4, parentId: 3, backendNodeId: 204, nodeType: 1, nodeName: 'DETAILS-PANEL' }),
            domNode({
                nodeId: 5,
                parentId: 4,
                backendNodeId: 205,
                nodeType: 11,
                nodeName: '#document-fragment',
                shadowRootType: 'open',
            }),
            domNode({ nodeId: 6, parentId: 5, backendNodeId: 206, nodeType: 1, nodeName: 'DETAILS' }),
            domNode({ nodeId: 7, parentId: 6, backendNodeId: 207, nodeType: 1, nodeName: 'SUMMARY' }),
        ]);
        expect(shadow.domByBackendId.get(207)?.structuralSelector).toBe('html:nth-of-type(1) > body:nth-of-type(1) > details-panel:nth-of-type(1) >> details:nth-of-type(1) > summary:nth-of-type(1)');
        const closedShadow = buildDomIndex([
            domNode({ nodeId: 1, backendNodeId: 211, nodeType: 9, nodeName: '#document' }),
            domNode({ nodeId: 2, parentId: 1, backendNodeId: 212, nodeType: 1, nodeName: 'HTML' }),
            domNode({ nodeId: 3, parentId: 2, backendNodeId: 213, nodeType: 1, nodeName: 'BODY' }),
            domNode({ nodeId: 4, parentId: 3, backendNodeId: 214, nodeType: 1, nodeName: 'DETAILS-PANEL' }),
            domNode({
                nodeId: 5,
                parentId: 4,
                backendNodeId: 215,
                nodeType: 11,
                nodeName: '#document-fragment',
                shadowRootType: 'closed',
            }),
            domNode({ nodeId: 6, parentId: 5, backendNodeId: 216, nodeType: 1, nodeName: 'SUMMARY' }),
        ]);
        expect(closedShadow.domByBackendId.get(216)?.structuralSelector).toBeUndefined();
        const iframe = buildDomIndex([
            domNode({ nodeId: 1, backendNodeId: 301, nodeType: 9, nodeName: '#document' }),
            domNode({ nodeId: 2, parentId: 1, backendNodeId: 302, nodeType: 1, nodeName: 'HTML' }),
            domNode({ nodeId: 3, parentId: 2, backendNodeId: 303, nodeType: 1, nodeName: 'BODY' }),
            domNode({ nodeId: 4, parentId: 3, backendNodeId: 304, nodeType: 1, nodeName: 'IFRAME' }),
            domNode({ nodeId: 5, parentId: 4, backendNodeId: 305, nodeType: 9, nodeName: '#document' }),
            domNode({ nodeId: 6, parentId: 5, backendNodeId: 306, nodeType: 1, nodeName: 'HTML' }),
            domNode({ nodeId: 7, parentId: 6, backendNodeId: 307, nodeType: 1, nodeName: 'BODY' }),
            domNode({ nodeId: 8, parentId: 7, backendNodeId: 308, nodeType: 1, nodeName: 'DETAILS' }),
            domNode({ nodeId: 9, parentId: 8, backendNodeId: 309, nodeType: 1, nodeName: 'SUMMARY' }),
        ]);
        expect(iframe.domByBackendId.get(309)?.structuralSelector).toBeUndefined();
    });
    it('anchors open-shadow summary selectors through host.shadowRoots metadata instead of a partial chain', () => {
        // Mirrors the real DOM.getFlattenedDocument shape: the shadow root node is
        // absent from the flat list and only reachable via the host's shadowRoots
        // metadata; shadow content points parentId at that missing node.
        const { domByBackendId } = buildDomIndex([
            domNode({ nodeId: 1, backendNodeId: 501, nodeType: 9, nodeName: '#document' }),
            domNode({ nodeId: 2, parentId: 1, backendNodeId: 502, nodeType: 1, nodeName: 'HTML' }),
            domNode({ nodeId: 3, parentId: 2, backendNodeId: 503, nodeType: 1, nodeName: 'BODY' }),
            domNode({ nodeId: 4, parentId: 3, backendNodeId: 504, nodeType: 1, nodeName: 'SECTION' }),
            domNode({ nodeId: 5, parentId: 4, backendNodeId: 505, nodeType: 1, nodeName: 'DETAILS' }),
            domNode({ nodeId: 6, parentId: 5, backendNodeId: 506, nodeType: 1, nodeName: 'SUMMARY' }),
            domNode({
                nodeId: 7,
                parentId: 3,
                backendNodeId: 507,
                nodeType: 1,
                nodeName: 'DIV',
                attributes: ['id', 'shadow-host'],
                shadowRoots: [
                    domNode({
                        nodeId: 8,
                        backendNodeId: 508,
                        nodeType: 11,
                        nodeName: '#document-fragment',
                        shadowRootType: 'open',
                    }),
                ],
            }),
            // Nodes 9 and 10 live in the open shadow root: their parentId 8 exists
            // only under the host's shadowRoots metadata, not in the flat list.
            domNode({ nodeId: 9, parentId: 8, backendNodeId: 509, nodeType: 1, nodeName: 'DETAILS' }),
            domNode({ nodeId: 10, parentId: 9, backendNodeId: 510, nodeType: 1, nodeName: 'SUMMARY' }),
        ]);
        const shadowSelector = domByBackendId.get(510)?.structuralSelector;
        expect(shadowSelector).toBe('html:nth-of-type(1) > body:nth-of-type(1) > div:nth-of-type(1) >> details:nth-of-type(1) > summary:nth-of-type(1)');
        expect(shadowSelector).not.toBe('details:nth-of-type(1) > summary:nth-of-type(1)');
        const lightSelector = domByBackendId.get(506)?.structuralSelector;
        expect(lightSelector).toBe('html:nth-of-type(1) > body:nth-of-type(1) > section:nth-of-type(1) > details:nth-of-type(1) > summary:nth-of-type(1)');
        expect(lightSelector).not.toBe(shadowSelector);
    });
    it('refuses summaries whose shadow boundary or ancestor chain cannot be proven to the root', () => {
        // Shadow content points parentId at a shadow root that is missing from the
        // flat list, and the host carries no shadowRoots metadata to recover the
        // link from: the chain cannot be proven, so no selector may be emitted.
        const withoutHostMetadata = buildDomIndex([
            domNode({ nodeId: 1, backendNodeId: 601, nodeType: 9, nodeName: '#document' }),
            domNode({ nodeId: 2, parentId: 1, backendNodeId: 602, nodeType: 1, nodeName: 'HTML' }),
            domNode({ nodeId: 3, parentId: 2, backendNodeId: 603, nodeType: 1, nodeName: 'BODY' }),
            domNode({ nodeId: 4, parentId: 99, backendNodeId: 604, nodeType: 1, nodeName: 'DETAILS' }),
            domNode({ nodeId: 5, parentId: 4, backendNodeId: 605, nodeType: 1, nodeName: 'SUMMARY' }),
        ]);
        expect(withoutHostMetadata.domByBackendId.get(605)?.structuralSelector).toBeUndefined();
        const closedShadow = buildDomIndex([
            domNode({ nodeId: 1, backendNodeId: 611, nodeType: 9, nodeName: '#document' }),
            domNode({ nodeId: 2, parentId: 1, backendNodeId: 612, nodeType: 1, nodeName: 'HTML' }),
            domNode({ nodeId: 3, parentId: 2, backendNodeId: 613, nodeType: 1, nodeName: 'BODY' }),
            domNode({
                nodeId: 4,
                parentId: 3,
                backendNodeId: 614,
                nodeType: 1,
                nodeName: 'DIV',
                shadowRoots: [
                    domNode({
                        nodeId: 5,
                        backendNodeId: 615,
                        nodeType: 11,
                        nodeName: '#document-fragment',
                        shadowRootType: 'closed',
                    }),
                ],
            }),
            domNode({ nodeId: 6, parentId: 5, backendNodeId: 616, nodeType: 1, nodeName: 'DETAILS' }),
            domNode({ nodeId: 7, parentId: 6, backendNodeId: 617, nodeType: 1, nodeName: 'SUMMARY' }),
        ]);
        expect(closedShadow.domByBackendId.get(617)?.structuralSelector).toBeUndefined();
        // Native <details> expose a user-agent shadow root with a slot in real
        // Chrome responses; it must never be crossed either.
        const userAgentShadow = buildDomIndex([
            domNode({ nodeId: 1, backendNodeId: 621, nodeType: 9, nodeName: '#document' }),
            domNode({ nodeId: 2, parentId: 1, backendNodeId: 622, nodeType: 1, nodeName: 'HTML' }),
            domNode({ nodeId: 3, parentId: 2, backendNodeId: 623, nodeType: 1, nodeName: 'BODY' }),
            domNode({
                nodeId: 4,
                parentId: 3,
                backendNodeId: 624,
                nodeType: 1,
                nodeName: 'DETAILS',
                shadowRoots: [
                    domNode({
                        nodeId: 5,
                        backendNodeId: 625,
                        nodeType: 11,
                        nodeName: '#document-fragment',
                        shadowRootType: 'user-agent',
                    }),
                ],
            }),
            domNode({ nodeId: 6, parentId: 5, backendNodeId: 626, nodeType: 1, nodeName: 'SLOT' }),
            domNode({ nodeId: 7, parentId: 6, backendNodeId: 627, nodeType: 1, nodeName: 'SUMMARY' }),
        ]);
        expect(userAgentShadow.domByBackendId.get(627)?.structuralSelector).toBeUndefined();
        const truncatedChain = buildDomIndex([
            domNode({ nodeId: 1, backendNodeId: 631, nodeType: 9, nodeName: '#document' }),
            domNode({ nodeId: 2, parentId: 1, backendNodeId: 632, nodeType: 1, nodeName: 'HTML' }),
            domNode({ nodeId: 3, parentId: 2, backendNodeId: 633, nodeType: 1, nodeName: 'BODY' }),
            domNode({ nodeId: 4, parentId: 3, backendNodeId: 634, nodeType: 1, nodeName: 'DETAILS' }),
            domNode({ nodeId: 5, parentId: 4, backendNodeId: 635, nodeType: 1, nodeName: 'SUMMARY' }),
            domNode({ nodeId: 6, parentId: 99, backendNodeId: 636, nodeType: 1, nodeName: 'DETAILS' }),
            domNode({ nodeId: 7, parentId: 6, backendNodeId: 637, nodeType: 1, nodeName: 'SUMMARY' }),
        ]);
        expect(truncatedChain.domByBackendId.get(637)?.structuralSelector).toBeUndefined();
        expect(truncatedChain.domByBackendId.get(635)?.structuralSelector).toBe('html:nth-of-type(1) > body:nth-of-type(1) > details:nth-of-type(1) > summary:nth-of-type(1)');
    });
});
//# sourceMappingURL=aria-snapshot.unit.test.js.map