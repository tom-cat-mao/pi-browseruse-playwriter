var firefoxDom = (function(exports) {
	Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
	//#region ../node_modules/.pnpm/dom-accessibility-api@0.7.1/node_modules/dom-accessibility-api/dist/polyfills/array.from.mjs
	/**
	* @source {https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/from#Polyfill}
	* but without thisArg (too hard to type, no need to `this`)
	*/
	var toStr = Object.prototype.toString;
	function isCallable(fn) {
		return typeof fn === "function" || toStr.call(fn) === "[object Function]";
	}
	function toInteger(value) {
		var number = Number(value);
		if (isNaN(number)) return 0;
		if (number === 0 || !isFinite(number)) return number;
		return (number > 0 ? 1 : -1) * Math.floor(Math.abs(number));
	}
	var maxSafeInteger = Math.pow(2, 53) - 1;
	function toLength(value) {
		var len = toInteger(value);
		return Math.min(Math.max(len, 0), maxSafeInteger);
	}
	/**
	* Creates an array from an iterable object.
	* @param iterable An iterable object to convert to an array.
	*/
	/**
	* Creates an array from an iterable object.
	* @param iterable An iterable object to convert to an array.
	* @param mapfn A mapping function to call on every element of the array.
	* @param thisArg Value of 'this' used to invoke the mapfn.
	*/
	function arrayFrom(arrayLike, mapFn) {
		var C = Array;
		var items = Object(arrayLike);
		if (arrayLike == null) throw new TypeError("Array.from requires an array-like object - not null or undefined");
		if (typeof mapFn !== "undefined") {
			if (!isCallable(mapFn)) throw new TypeError("Array.from: when provided, the second argument must be a function");
		}
		var len = toLength(items.length);
		var A = isCallable(C) ? Object(new C(len)) : new Array(len);
		var k = 0;
		var kValue;
		while (k < len) {
			kValue = items[k];
			if (mapFn) A[k] = mapFn(kValue, k);
			else A[k] = kValue;
			k += 1;
		}
		A.length = len;
		return A;
	}
	//#endregion
	//#region ../node_modules/.pnpm/dom-accessibility-api@0.7.1/node_modules/dom-accessibility-api/dist/polyfills/SetLike.mjs
	function _typeof(o) {
		"@babel/helpers - typeof";
		return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o) {
			return typeof o;
		} : function(o) {
			return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o;
		}, _typeof(o);
	}
	function _classCallCheck(instance, Constructor) {
		if (!(instance instanceof Constructor)) throw new TypeError("Cannot call a class as a function");
	}
	function _defineProperties(target, props) {
		for (var i = 0; i < props.length; i++) {
			var descriptor = props[i];
			descriptor.enumerable = descriptor.enumerable || false;
			descriptor.configurable = true;
			if ("value" in descriptor) descriptor.writable = true;
			Object.defineProperty(target, _toPropertyKey(descriptor.key), descriptor);
		}
	}
	function _createClass(Constructor, protoProps, staticProps) {
		if (protoProps) _defineProperties(Constructor.prototype, protoProps);
		if (staticProps) _defineProperties(Constructor, staticProps);
		Object.defineProperty(Constructor, "prototype", { writable: false });
		return Constructor;
	}
	function _defineProperty(obj, key, value) {
		key = _toPropertyKey(key);
		if (key in obj) Object.defineProperty(obj, key, {
			value,
			enumerable: true,
			configurable: true,
			writable: true
		});
		else obj[key] = value;
		return obj;
	}
	function _toPropertyKey(t) {
		var i = _toPrimitive(t, "string");
		return "symbol" == _typeof(i) ? i : i + "";
	}
	function _toPrimitive(t, r) {
		if ("object" != _typeof(t) || !t) return t;
		var e = t[Symbol.toPrimitive];
		if (void 0 !== e) {
			var i = e.call(t, r || "default");
			if ("object" != _typeof(i)) return i;
			throw new TypeError("@@toPrimitive must return a primitive value.");
		}
		return ("string" === r ? String : Number)(t);
	}
	var SetLike_default = typeof Set === "undefined" ? Set : /* @__PURE__ */ function() {
		function SetLike() {
			var items = arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : [];
			_classCallCheck(this, SetLike);
			_defineProperty(this, "items", void 0);
			this.items = items;
		}
		return _createClass(SetLike, [
			{
				key: "add",
				value: function add(value) {
					if (this.has(value) === false) this.items.push(value);
					return this;
				}
			},
			{
				key: "clear",
				value: function clear() {
					this.items = [];
				}
			},
			{
				key: "delete",
				value: function _delete(value) {
					var previousLength = this.items.length;
					this.items = this.items.filter(function(item) {
						return item !== value;
					});
					return previousLength !== this.items.length;
				}
			},
			{
				key: "forEach",
				value: function forEach(callbackfn) {
					var _this = this;
					this.items.forEach(function(item) {
						callbackfn(item, item, _this);
					});
				}
			},
			{
				key: "has",
				value: function has(value) {
					return this.items.indexOf(value) !== -1;
				}
			},
			{
				key: "size",
				get: function get() {
					return this.items.length;
				}
			}
		]);
	}();
	//#endregion
	//#region ../node_modules/.pnpm/dom-accessibility-api@0.7.1/node_modules/dom-accessibility-api/dist/getRole.mjs
	/**
	* Safe Element.localName for all supported environments
	* @param element
	*/
	function getLocalName(element) {
		var _element$localName;
		return (_element$localName = element.localName) !== null && _element$localName !== void 0 ? _element$localName : element.tagName.toLowerCase();
	}
	var localNameToRoleMappings = {
		article: "article",
		aside: "complementary",
		button: "button",
		datalist: "listbox",
		dd: "definition",
		details: "group",
		dialog: "dialog",
		dt: "term",
		fieldset: "group",
		figure: "figure",
		form: "form",
		footer: "contentinfo",
		h1: "heading",
		h2: "heading",
		h3: "heading",
		h4: "heading",
		h5: "heading",
		h6: "heading",
		header: "banner",
		hr: "separator",
		html: "document",
		legend: "legend",
		li: "listitem",
		math: "math",
		main: "main",
		menu: "list",
		nav: "navigation",
		ol: "list",
		optgroup: "group",
		option: "option",
		output: "status",
		progress: "progressbar",
		section: "region",
		summary: "button",
		table: "table",
		tbody: "rowgroup",
		textarea: "textbox",
		tfoot: "rowgroup",
		td: "cell",
		th: "columnheader",
		thead: "rowgroup",
		tr: "row",
		ul: "list"
	};
	var prohibitedAttributes = {
		caption: new Set(["aria-label", "aria-labelledby"]),
		code: new Set(["aria-label", "aria-labelledby"]),
		deletion: new Set(["aria-label", "aria-labelledby"]),
		emphasis: new Set(["aria-label", "aria-labelledby"]),
		generic: new Set([
			"aria-label",
			"aria-labelledby",
			"aria-roledescription"
		]),
		insertion: new Set(["aria-label", "aria-labelledby"]),
		none: new Set(["aria-label", "aria-labelledby"]),
		paragraph: new Set(["aria-label", "aria-labelledby"]),
		presentation: new Set(["aria-label", "aria-labelledby"]),
		strong: new Set(["aria-label", "aria-labelledby"]),
		subscript: new Set(["aria-label", "aria-labelledby"]),
		superscript: new Set(["aria-label", "aria-labelledby"])
	};
	/**
	*
	* @param element
	* @param role The role used for this element. This is specified to control whether you want to use the implicit or explicit role.
	*/
	function hasGlobalAriaAttributes(element, role) {
		return [
			"aria-atomic",
			"aria-busy",
			"aria-controls",
			"aria-current",
			"aria-description",
			"aria-describedby",
			"aria-details",
			"aria-dropeffect",
			"aria-flowto",
			"aria-grabbed",
			"aria-hidden",
			"aria-keyshortcuts",
			"aria-label",
			"aria-labelledby",
			"aria-live",
			"aria-owns",
			"aria-relevant",
			"aria-roledescription"
		].some(function(attributeName) {
			var _prohibitedAttributes;
			return element.hasAttribute(attributeName) && !((_prohibitedAttributes = prohibitedAttributes[role]) !== null && _prohibitedAttributes !== void 0 && _prohibitedAttributes.has(attributeName));
		});
	}
	function ignorePresentationalRole(element, implicitRole) {
		return hasGlobalAriaAttributes(element, implicitRole);
	}
	function getRole(element) {
		var explicitRole = getExplicitRole(element);
		if (explicitRole === null || presentationRoles.indexOf(explicitRole) !== -1) {
			var implicitRole = getImplicitRole(element);
			if (presentationRoles.indexOf(explicitRole || "") === -1 || ignorePresentationalRole(element, implicitRole || "")) return implicitRole;
		}
		return explicitRole;
	}
	function getImplicitRole(element) {
		var mappedByTag = localNameToRoleMappings[getLocalName(element)];
		if (mappedByTag !== void 0) return mappedByTag;
		switch (getLocalName(element)) {
			case "a":
			case "area":
			case "link":
				if (element.hasAttribute("href")) return "link";
				break;
			case "img":
				if (element.getAttribute("alt") === "" && !ignorePresentationalRole(element, "img")) return "presentation";
				return "img";
			case "input":
				var type = element.type;
				switch (type) {
					case "button":
					case "image":
					case "reset":
					case "submit": return "button";
					case "checkbox":
					case "radio": return type;
					case "range": return "slider";
					case "email":
					case "tel":
					case "text":
					case "url":
						if (element.hasAttribute("list")) return "combobox";
						return "textbox";
					case "search":
						if (element.hasAttribute("list")) return "combobox";
						return "searchbox";
					case "number": return "spinbutton";
					default: return null;
				}
			case "select":
				if (element.hasAttribute("multiple") || element.size > 1) return "listbox";
				return "combobox";
		}
		return null;
	}
	function getExplicitRole(element) {
		var role = element.getAttribute("role");
		if (role !== null) {
			var explicitRole = role.trim().split(" ")[0];
			if (explicitRole.length > 0) return explicitRole;
		}
		return null;
	}
	//#endregion
	//#region ../node_modules/.pnpm/dom-accessibility-api@0.7.1/node_modules/dom-accessibility-api/dist/util.mjs
	var presentationRoles = ["presentation", "none"];
	function isElement(node) {
		return node !== null && node.nodeType === node.ELEMENT_NODE;
	}
	function isHTMLTableCaptionElement(node) {
		return isElement(node) && getLocalName(node) === "caption";
	}
	function isHTMLInputElement(node) {
		return isElement(node) && getLocalName(node) === "input";
	}
	function isHTMLOptGroupElement(node) {
		return isElement(node) && getLocalName(node) === "optgroup";
	}
	function isHTMLSelectElement(node) {
		return isElement(node) && getLocalName(node) === "select";
	}
	function isHTMLTableElement(node) {
		return isElement(node) && getLocalName(node) === "table";
	}
	function isHTMLTextAreaElement(node) {
		return isElement(node) && getLocalName(node) === "textarea";
	}
	function safeWindow(node) {
		var defaultView = (node.ownerDocument === null ? node : node.ownerDocument).defaultView;
		if (defaultView === null) throw new TypeError("no window available");
		return defaultView;
	}
	function isHTMLFieldSetElement(node) {
		return isElement(node) && getLocalName(node) === "fieldset";
	}
	function isHTMLLegendElement(node) {
		return isElement(node) && getLocalName(node) === "legend";
	}
	function isHTMLSlotElement(node) {
		return isElement(node) && getLocalName(node) === "slot";
	}
	function isSVGElement(node) {
		return isElement(node) && node.ownerSVGElement !== void 0;
	}
	function isSVGSVGElement(node) {
		return isElement(node) && getLocalName(node) === "svg";
	}
	function isSVGTitleElement(node) {
		return isSVGElement(node) && getLocalName(node) === "title";
	}
	/**
	*
	* @param {Node} node -
	* @param {string} attributeName -
	* @returns {Element[]} -
	*/
	function queryIdRefs(node, attributeName) {
		if (isElement(node) && node.hasAttribute(attributeName)) {
			var ids = node.getAttribute(attributeName).split(" ");
			var root = node.getRootNode ? node.getRootNode() : node.ownerDocument;
			return ids.map(function(id) {
				return root.getElementById(id);
			}).filter(function(element) {
				return element !== null;
			});
		}
		return [];
	}
	function hasAnyConcreteRoles(node, roles) {
		if (isElement(node)) return roles.indexOf(getRole(node)) !== -1;
		return false;
	}
	//#endregion
	//#region ../node_modules/.pnpm/dom-accessibility-api@0.7.1/node_modules/dom-accessibility-api/dist/accessible-name-and-description.mjs
	/**
	* implements https://w3c.github.io/accname/
	*/
	/**
	*  A string of characters where all carriage returns, newlines, tabs, and form-feeds are replaced with a single space, and multiple spaces are reduced to a single space. The string contains only character data; it does not contain any markup.
	*/
	/**
	* interface for an options-bag where `window.getComputedStyle` can be mocked
	*/
	/**
	*
	* @param {string} string -
	* @returns {FlatString} -
	*/
	function asFlatString(s) {
		return s.trim().replace(/\s\s+/g, " ");
	}
	/**
	*
	* @param node -
	* @param options - These are not optional to prevent accidentally calling it without options in `computeAccessibleName`
	* @returns {boolean} -
	*/
	function isHidden(node, getComputedStyleImplementation) {
		if (!isElement(node)) return false;
		if (node.hasAttribute("hidden") || node.getAttribute("aria-hidden") === "true") return true;
		var style = getComputedStyleImplementation(node);
		return style.getPropertyValue("display") === "none" || style.getPropertyValue("visibility") === "hidden";
	}
	/**
	* @param {Node} node -
	* @returns {boolean} - As defined in step 2E of https://w3c.github.io/accname/#mapping_additional_nd_te
	*/
	function isControl(node) {
		return hasAnyConcreteRoles(node, [
			"button",
			"combobox",
			"listbox",
			"textbox"
		]) || hasAbstractRole(node, "range");
	}
	function hasAbstractRole(node, role) {
		if (!isElement(node)) return false;
		switch (role) {
			case "range": return hasAnyConcreteRoles(node, [
				"meter",
				"progressbar",
				"scrollbar",
				"slider",
				"spinbutton"
			]);
			default: throw new TypeError("No knowledge about abstract role '".concat(role, "'. This is likely a bug :("));
		}
	}
	/**
	* element.querySelectorAll but also considers owned tree
	* @param element
	* @param selectors
	*/
	function querySelectorAllSubtree(element, selectors) {
		var elements = arrayFrom(element.querySelectorAll(selectors));
		queryIdRefs(element, "aria-owns").forEach(function(root) {
			elements.push.apply(elements, arrayFrom(root.querySelectorAll(selectors)));
		});
		return elements;
	}
	function querySelectedOptions(listbox) {
		if (isHTMLSelectElement(listbox)) return listbox.selectedOptions || querySelectorAllSubtree(listbox, "[selected]");
		return querySelectorAllSubtree(listbox, "[aria-selected=\"true\"]");
	}
	function isMarkedPresentational(node) {
		return hasAnyConcreteRoles(node, presentationRoles);
	}
	/**
	* Elements specifically listed in html-aam
	*
	* We don't need this for `label` or `legend` elements.
	* Their implicit roles already allow "naming from content".
	*
	* sources:
	*
	* - https://w3c.github.io/html-aam/#table-element
	*/
	function isNativeHostLanguageTextAlternativeElement(node) {
		return isHTMLTableCaptionElement(node);
	}
	/**
	* https://w3c.github.io/aria/#namefromcontent
	*/
	function allowsNameFromContent(node) {
		return hasAnyConcreteRoles(node, [
			"button",
			"cell",
			"checkbox",
			"columnheader",
			"gridcell",
			"heading",
			"label",
			"legend",
			"link",
			"menuitem",
			"menuitemcheckbox",
			"menuitemradio",
			"option",
			"radio",
			"row",
			"rowheader",
			"switch",
			"tab",
			"tooltip",
			"treeitem"
		]);
	}
	/**
	* TODO https://github.com/eps1lon/dom-accessibility-api/issues/100
	*/
	function isDescendantOfNativeHostLanguageTextAlternativeElement(node) {
		return false;
	}
	function getValueOfTextbox(element) {
		if (isHTMLInputElement(element) || isHTMLTextAreaElement(element)) return element.value;
		return element.textContent || "";
	}
	function getTextualContent(declaration) {
		var content = declaration.getPropertyValue("content");
		if (/^["'].*["']$/.test(content)) return content.slice(1, -1);
		return "";
	}
	/**
	* https://html.spec.whatwg.org/multipage/forms.html#category-label
	* TODO: form-associated custom elements
	* @param element
	*/
	function isLabelableElement(element) {
		var localName = getLocalName(element);
		return localName === "button" || localName === "input" && element.getAttribute("type") !== "hidden" || localName === "meter" || localName === "output" || localName === "progress" || localName === "select" || localName === "textarea";
	}
	/**
	* > [...], then the first such descendant in tree order is the label element's labeled control.
	* -- https://html.spec.whatwg.org/multipage/forms.html#labeled-control
	* @param element
	*/
	function findLabelableElement(element) {
		if (isLabelableElement(element)) return element;
		var labelableElement = null;
		element.childNodes.forEach(function(childNode) {
			if (labelableElement === null && isElement(childNode)) {
				var descendantLabelableElement = findLabelableElement(childNode);
				if (descendantLabelableElement !== null) labelableElement = descendantLabelableElement;
			}
		});
		return labelableElement;
	}
	/**
	* Polyfill of HTMLLabelElement.control
	* https://html.spec.whatwg.org/multipage/forms.html#labeled-control
	* @param label
	*/
	function getControlOfLabel(label) {
		if (label.control !== void 0) return label.control;
		var htmlFor = label.getAttribute("for");
		if (htmlFor !== null) return label.ownerDocument.getElementById(htmlFor);
		return findLabelableElement(label);
	}
	/**
	* Polyfill of HTMLInputElement.labels
	* https://developer.mozilla.org/en-US/docs/Web/API/HTMLInputElement/labels
	* @param element
	*/
	function getLabels(element) {
		var labelsProperty = element.labels;
		if (labelsProperty === null) return labelsProperty;
		if (labelsProperty !== void 0) return arrayFrom(labelsProperty);
		if (!isLabelableElement(element)) return null;
		var document = element.ownerDocument;
		return arrayFrom(document.querySelectorAll("label")).filter(function(label) {
			return getControlOfLabel(label) === element;
		});
	}
	/**
	* Gets the contents of a slot used for computing the accname
	* @param slot
	*/
	function getSlotContents(slot) {
		var assignedNodes = slot.assignedNodes();
		if (assignedNodes.length === 0) return arrayFrom(slot.childNodes);
		return assignedNodes;
	}
	/**
	* implements https://w3c.github.io/accname/#mapping_additional_nd_te
	* @param root
	* @param options
	* @returns
	*/
	function computeTextAlternative(root) {
		var options = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : {};
		var consultedNodes = new SetLike_default();
		var computedStyles = typeof Map === "undefined" ? void 0 : /* @__PURE__ */ new Map();
		var window = safeWindow(root);
		var _options$compute = options.compute, compute = _options$compute === void 0 ? "name" : _options$compute, _options$computedStyl = options.computedStyleSupportsPseudoElements, computedStyleSupportsPseudoElements = _options$computedStyl === void 0 ? options.getComputedStyle !== void 0 : _options$computedStyl, _options$getComputedS = options.getComputedStyle, uncachedGetComputedStyle = _options$getComputedS === void 0 ? window.getComputedStyle.bind(window) : _options$getComputedS, _options$hidden = options.hidden, hidden = _options$hidden === void 0 ? false : _options$hidden;
		var getComputedStyle = function getComputedStyle(el, pseudoElement) {
			if (pseudoElement !== void 0) throw new Error("use uncachedGetComputedStyle directly for pseudo elements");
			if (computedStyles === void 0) return uncachedGetComputedStyle(el);
			var cachedStyles = computedStyles.get(el);
			if (cachedStyles) return cachedStyles;
			var style = uncachedGetComputedStyle(el, pseudoElement);
			computedStyles.set(el, style);
			return style;
		};
		function computeMiscTextAlternative(node, context) {
			var accumulatedText = "";
			if (isElement(node) && computedStyleSupportsPseudoElements) {
				var beforeContent = getTextualContent(uncachedGetComputedStyle(node, "::before"));
				accumulatedText = "".concat(beforeContent, " ").concat(accumulatedText);
			}
			(isHTMLSlotElement(node) ? getSlotContents(node) : arrayFrom(node.childNodes).concat(queryIdRefs(node, "aria-owns"))).forEach(function(child) {
				var result = computeTextAlternative(child, {
					isEmbeddedInLabel: context.isEmbeddedInLabel,
					isReferenced: false,
					recursion: true
				});
				var separator = (isElement(child) ? getComputedStyle(child).getPropertyValue("display") : "inline") !== "inline" ? " " : "";
				accumulatedText += "".concat(separator).concat(result).concat(separator);
			});
			if (isElement(node) && computedStyleSupportsPseudoElements) {
				var afterContent = getTextualContent(uncachedGetComputedStyle(node, "::after"));
				accumulatedText = "".concat(accumulatedText, " ").concat(afterContent);
			}
			return accumulatedText.trim();
		}
		/**
		*
		* @param element
		* @param attributeName
		* @returns A string non-empty string or `null`
		*/
		function useAttribute(element, attributeName) {
			var attribute = element.getAttributeNode(attributeName);
			if (attribute !== null && !consultedNodes.has(attribute) && attribute.value.trim() !== "") {
				consultedNodes.add(attribute);
				return attribute.value;
			}
			return null;
		}
		function computeTooltipAttributeValue(node) {
			if (!isElement(node)) return null;
			return useAttribute(node, "title");
		}
		function computeElementTextAlternative(node) {
			if (!isElement(node)) return null;
			if (isHTMLFieldSetElement(node)) {
				consultedNodes.add(node);
				var children = arrayFrom(node.childNodes);
				for (var i = 0; i < children.length; i += 1) {
					var child = children[i];
					if (isHTMLLegendElement(child)) return computeTextAlternative(child, {
						isEmbeddedInLabel: false,
						isReferenced: false,
						recursion: false
					});
				}
			} else if (isHTMLTableElement(node)) {
				consultedNodes.add(node);
				var _children = arrayFrom(node.childNodes);
				for (var _i = 0; _i < _children.length; _i += 1) {
					var _child = _children[_i];
					if (isHTMLTableCaptionElement(_child)) return computeTextAlternative(_child, {
						isEmbeddedInLabel: false,
						isReferenced: false,
						recursion: false
					});
				}
			} else if (isSVGSVGElement(node)) {
				consultedNodes.add(node);
				var _children2 = arrayFrom(node.childNodes);
				for (var _i2 = 0; _i2 < _children2.length; _i2 += 1) {
					var _child2 = _children2[_i2];
					if (isSVGTitleElement(_child2)) return _child2.textContent;
				}
				return null;
			} else if (getLocalName(node) === "img" || getLocalName(node) === "area") {
				var nameFromAlt = useAttribute(node, "alt");
				if (nameFromAlt !== null) return nameFromAlt;
			} else if (isHTMLOptGroupElement(node)) {
				var nameFromLabel = useAttribute(node, "label");
				if (nameFromLabel !== null) return nameFromLabel;
			}
			if (isHTMLInputElement(node) && (node.type === "button" || node.type === "submit" || node.type === "reset")) {
				var nameFromValue = useAttribute(node, "value");
				if (nameFromValue !== null) return nameFromValue;
				if (node.type === "submit") return "Submit";
				if (node.type === "reset") return "Reset";
			}
			var labels = getLabels(node);
			if (labels !== null && labels.length !== 0) {
				consultedNodes.add(node);
				return arrayFrom(labels).map(function(element) {
					return computeTextAlternative(element, {
						isEmbeddedInLabel: true,
						isReferenced: false,
						recursion: true
					});
				}).filter(function(label) {
					return label.length > 0;
				}).join(" ");
			}
			if (isHTMLInputElement(node) && node.type === "image") {
				var _nameFromAlt = useAttribute(node, "alt");
				if (_nameFromAlt !== null) return _nameFromAlt;
				var nameFromTitle = useAttribute(node, "title");
				if (nameFromTitle !== null) return nameFromTitle;
				return "Submit Query";
			}
			if (hasAnyConcreteRoles(node, ["button"])) {
				var nameFromSubTree = computeMiscTextAlternative(node, {
					isEmbeddedInLabel: false,
					isReferenced: false
				});
				if (nameFromSubTree !== "") return nameFromSubTree;
			}
			return null;
		}
		function computeTextAlternative(current, context) {
			if (consultedNodes.has(current)) return "";
			if (!hidden && isHidden(current, getComputedStyle) && !context.isReferenced) {
				consultedNodes.add(current);
				return "";
			}
			var labelAttributeNode = isElement(current) ? current.getAttributeNode("aria-labelledby") : null;
			var labelElements = labelAttributeNode !== null && !consultedNodes.has(labelAttributeNode) ? queryIdRefs(current, "aria-labelledby") : [];
			if (compute === "name" && !context.isReferenced && labelElements.length > 0) {
				consultedNodes.add(labelAttributeNode);
				return labelElements.map(function(element) {
					return computeTextAlternative(element, {
						isEmbeddedInLabel: context.isEmbeddedInLabel,
						isReferenced: true,
						recursion: false
					});
				}).join(" ");
			}
			var skipToStep2E = context.recursion && isControl(current) && compute === "name";
			if (!skipToStep2E) {
				var ariaLabel = (isElement(current) && current.getAttribute("aria-label") || "").trim();
				if (ariaLabel !== "" && compute === "name") {
					consultedNodes.add(current);
					return ariaLabel;
				}
				if (!isMarkedPresentational(current)) {
					var elementTextAlternative = computeElementTextAlternative(current);
					if (elementTextAlternative !== null) {
						consultedNodes.add(current);
						return elementTextAlternative;
					}
				}
			}
			if (hasAnyConcreteRoles(current, ["menu"])) {
				consultedNodes.add(current);
				return "";
			}
			if (skipToStep2E || context.isEmbeddedInLabel || context.isReferenced) {
				if (hasAnyConcreteRoles(current, ["combobox", "listbox"])) {
					consultedNodes.add(current);
					var selectedOptions = querySelectedOptions(current);
					if (selectedOptions.length === 0) return isHTMLInputElement(current) ? current.value : "";
					return arrayFrom(selectedOptions).map(function(selectedOption) {
						return computeTextAlternative(selectedOption, {
							isEmbeddedInLabel: context.isEmbeddedInLabel,
							isReferenced: false,
							recursion: true
						});
					}).join(" ");
				}
				if (hasAbstractRole(current, "range")) {
					consultedNodes.add(current);
					if (current.hasAttribute("aria-valuetext")) return current.getAttribute("aria-valuetext");
					if (current.hasAttribute("aria-valuenow")) return current.getAttribute("aria-valuenow");
					return current.getAttribute("value") || "";
				}
				if (hasAnyConcreteRoles(current, ["textbox"])) {
					consultedNodes.add(current);
					return getValueOfTextbox(current);
				}
			}
			if (allowsNameFromContent(current) || isElement(current) && context.isReferenced || isNativeHostLanguageTextAlternativeElement(current) || isDescendantOfNativeHostLanguageTextAlternativeElement(current)) {
				var accumulatedText2F = computeMiscTextAlternative(current, {
					isEmbeddedInLabel: context.isEmbeddedInLabel,
					isReferenced: false
				});
				if (accumulatedText2F !== "") {
					consultedNodes.add(current);
					return accumulatedText2F;
				}
			}
			if (current.nodeType === current.TEXT_NODE) {
				consultedNodes.add(current);
				return current.textContent || "";
			}
			if (context.recursion) {
				consultedNodes.add(current);
				return computeMiscTextAlternative(current, {
					isEmbeddedInLabel: context.isEmbeddedInLabel,
					isReferenced: false
				});
			}
			var tooltipAttributeValue = computeTooltipAttributeValue(current);
			if (tooltipAttributeValue !== null) {
				consultedNodes.add(current);
				return tooltipAttributeValue;
			}
			consultedNodes.add(current);
			return "";
		}
		return asFlatString(computeTextAlternative(root, {
			isEmbeddedInLabel: false,
			isReferenced: compute === "description",
			recursion: false
		}));
	}
	//#endregion
	//#region ../node_modules/.pnpm/dom-accessibility-api@0.7.1/node_modules/dom-accessibility-api/dist/accessible-name.mjs
	/**
	* https://w3c.github.io/aria/#namefromprohibited
	*/
	function prohibitsNaming(node) {
		return hasAnyConcreteRoles(node, [
			"caption",
			"code",
			"deletion",
			"emphasis",
			"generic",
			"insertion",
			"none",
			"paragraph",
			"presentation",
			"strong",
			"subscript",
			"superscript"
		]);
	}
	/**
	* implements https://w3c.github.io/accname/#mapping_additional_nd_name
	* @param root
	* @param options
	* @returns
	*/
	function computeAccessibleName(root) {
		var options = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : {};
		if (prohibitsNaming(root)) return "";
		return computeTextAlternative(root, options);
	}
	//#endregion
	//#region ../node_modules/.pnpm/dom-accessibility-api@0.7.1/node_modules/dom-accessibility-api/dist/is-inaccessible.mjs
	/**
	* Partial implementation https://www.w3.org/TR/wai-aria-1.2/#tree_exclusion
	* which should only be used for elements with a non-presentational role i.e.
	* `role="none"` and `role="presentation"` will not be excluded.
	*
	* Implements aria-hidden semantics (i.e. parent overrides child)
	* Ignores "Child Presentational: True" characteristics
	*
	* @param element
	* @param options
	* @returns {boolean} true if excluded, otherwise false
	*/
	function isInaccessible(element) {
		var _element$ownerDocumen;
		var options = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : {};
		var _options$getComputedS = options.getComputedStyle, getComputedStyle = _options$getComputedS === void 0 ? (_element$ownerDocumen = element.ownerDocument.defaultView) === null || _element$ownerDocumen === void 0 ? void 0 : _element$ownerDocumen.getComputedStyle : _options$getComputedS, _options$isSubtreeIna = options.isSubtreeInaccessible, isSubtreeInaccessibleImpl = _options$isSubtreeIna === void 0 ? isSubtreeInaccessible : _options$isSubtreeIna;
		if (typeof getComputedStyle !== "function") throw new TypeError("Owner document of the element needs to have an associated window.");
		if (getComputedStyle(element).visibility === "hidden") return true;
		var currentElement = element;
		while (currentElement) {
			if (isSubtreeInaccessibleImpl(currentElement, { getComputedStyle })) return true;
			currentElement = currentElement.parentElement;
		}
		return false;
	}
	/**
	*
	* @param element
	* @param options
	* @returns {boolean} - `true` if every child of the element is inaccessible
	*/
	function isSubtreeInaccessible(element) {
		var _element$ownerDocumen2;
		var _options$getComputedS2 = (arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : {}).getComputedStyle, getComputedStyle = _options$getComputedS2 === void 0 ? (_element$ownerDocumen2 = element.ownerDocument.defaultView) === null || _element$ownerDocumen2 === void 0 ? void 0 : _element$ownerDocumen2.getComputedStyle : _options$getComputedS2;
		if (typeof getComputedStyle !== "function") throw new TypeError("Owner document of the element needs to have an associated window.");
		if (element.hidden === true) return true;
		if (element.getAttribute("aria-hidden") === "true") return true;
		if (getComputedStyle(element).display === "none") return true;
		return false;
	}
	//#endregion
	//#region src/firefox-dom-locators.ts
	var FirefoxDomError = class extends Error {
		code;
		constructor(options) {
			super(options.message);
			this.code = options.code ?? "execution-failed";
		}
	};
	function normalizeText(value) {
		return value.replace(/[\u200b\u00ad]/g, "").replace(/\s+/g, " ").trim();
	}
	function textMatches(options) {
		const actual = normalizeText(options.actual);
		const expected = normalizeText(options.expected);
		return options.exact ? actual === expected : actual.toLowerCase().includes(expected.toLowerCase());
	}
	function accessibleName(element) {
		return computeAccessibleName(element, { computedStyleSupportsPseudoElements: false });
	}
	function elementRole(element) {
		return getRole(element);
	}
	function composedParent(element) {
		if (element.assignedSlot) return element.assignedSlot;
		if (element.parentElement) return element.parentElement;
		const root = element.getRootNode();
		return root.nodeType === 11 && "host" in root ? root.host : null;
	}
	function isDisabled(element) {
		for (let current = element; current; current = composedParent(current)) if (current.getAttribute("aria-disabled") === "true" || current.hasAttribute("inert")) return true;
		return element.matches(":disabled");
	}
	function isEditable(element) {
		if (isDisabled(element) || element.getAttribute("aria-readonly") === "true") return false;
		if (element.localName === "input" || element.localName === "textarea") {
			if (element.hasAttribute("readonly")) return false;
			return element.localName === "textarea" || !new Set([
				"checkbox",
				"radio",
				"file",
				"button",
				"submit",
				"reset",
				"image",
				"hidden",
				"range",
				"color"
			]).has(element.type);
		}
		for (let current = element; current; current = composedParent(current)) {
			const editable = current.getAttribute("contenteditable");
			if (editable !== null) return editable === "" || editable === "true" || editable === "plaintext-only";
		}
		return false;
	}
	function isVisible(element) {
		if (!element.isConnected) return false;
		for (let current = element; current; current = composedParent(current)) {
			const style = current.ownerDocument.defaultView?.getComputedStyle(current);
			if (style?.display === "none" || style?.visibility === "hidden" || style?.visibility === "collapse") return false;
		}
		const rect = element.getBoundingClientRect();
		return rect.width > 0 && rect.height > 0;
	}
	function computedStyleOf(element) {
		const view = element.ownerDocument.defaultView;
		if (!view) throw new TypeError("Owner document of the element needs to have an associated window.");
		return view.getComputedStyle(element);
	}
	function ariaVisible(element) {
		for (let current = element; current; current = composedParent(current)) if (isInaccessible(current, { getComputedStyle: computedStyleOf }) || current.hasAttribute("inert")) return false;
		return true;
	}
	function allElements(root) {
		const result = [];
		const visit = (current) => {
			for (const element of current.querySelectorAll("*")) {
				result.push(element);
				if (element.shadowRoot) visit(element.shadowRoot);
			}
		};
		const rootShadow = root.nodeType === 1 ? root.shadowRoot : null;
		if (rootShadow) visit(rootShadow);
		visit(root);
		return result;
	}
	function elementText(element) {
		if ([
			"script",
			"style",
			"noscript",
			"template"
		].includes(element.localName)) return "";
		if (element.localName === "input" && [
			"submit",
			"button",
			"reset"
		].includes(element.type)) return element.value;
		const parts = [];
		for (const child of element.childNodes) {
			if (child.nodeType === 3) parts.push(child.textContent ?? "");
			if (child.nodeType === 1) parts.push(elementText(child));
		}
		if (element.shadowRoot) for (const child of element.shadowRoot.children) parts.push(elementText(child));
		return normalizeText(parts.join(" "));
	}
	function labelTexts(element) {
		const labelledBy = element.getAttribute("aria-labelledby");
		if (labelledBy) {
			const root = element.getRootNode();
			const text = labelledBy.split(/\s+/).map((id) => {
				return root.getElementById(id)?.textContent ?? "";
			}).join(" ");
			if (text) return [text];
		}
		const ariaLabel = element.getAttribute("aria-label");
		if (ariaLabel) return [ariaLabel];
		if ("labels" in element) {
			const labels = element.labels;
			if (labels) return Array.from(labels).map((label) => {
				return elementText(label);
			});
		}
		return [];
	}
	function roleStateMatches(options) {
		const { element, step } = options;
		const states = step.options;
		if (!states) return true;
		if (states.disabled !== void 0 && isDisabled(element) !== states.disabled) return false;
		if (states.level !== void 0) {
			if (Number(element.getAttribute("aria-level") ?? (/^h[1-6]$/.test(element.localName) ? element.localName.slice(1) : "0")) !== states.level) return false;
		}
		for (const name of [
			"checked",
			"selected",
			"expanded",
			"pressed"
		]) {
			const expected = states[name];
			if (expected === void 0) continue;
			const attr = element.getAttribute(`aria-${name}`);
			let actual;
			if (attr === "true" || attr === "false") actual = attr === "true";
			else if (attr === null && name === "checked" && element.matches("input[type=checkbox],input[type=radio]")) actual = element.checked;
			else if (attr === null && name === "selected" && element.localName === "option") actual = element.selected;
			else if (attr === null && name === "expanded" && element.localName === "summary" && element.parentElement?.localName === "details") actual = element.parentElement.hasAttribute("open");
			if (actual !== expected) return false;
		}
		return true;
	}
	function selectElements(options) {
		const { root, step } = options;
		const elements = allElements(root);
		if (step.engine === "css") {
			const results = /* @__PURE__ */ new Set();
			const query = (scope) => {
				for (const element of scope.querySelectorAll(step.value)) results.add(element);
			};
			try {
				query(root);
				const rootShadow = root.nodeType === 1 ? root.shadowRoot : null;
				if (rootShadow) query(rootShadow);
				for (const element of elements) if (element.shadowRoot) query(element.shadowRoot);
			} catch (error) {
				throw new FirefoxDomError({
					code: "invalid-request",
					message: `Invalid CSS selector ${JSON.stringify(step.value)}: ${String(error)}`
				});
			}
			return [...results];
		}
		const matches = (element) => {
			if (step.engine === "role") {
				if (elementRole(element) !== step.value || !step.options?.includeHidden && !ariaVisible(element)) return false;
				if (step.name !== void 0 && !textMatches({
					actual: accessibleName(element),
					expected: step.name,
					exact: step.exact
				})) return false;
				return roleStateMatches({
					element,
					step
				});
			}
			if (step.engine === "text") return textMatches({
				actual: elementText(element),
				expected: step.value,
				exact: step.exact
			});
			if (step.engine === "label") return labelTexts(element).some((text) => {
				return textMatches({
					actual: text,
					expected: step.value,
					exact: step.exact
				});
			});
			if (step.engine === "css") return false;
			const attr = {
				placeholder: "placeholder",
				testId: "data-testid",
				alt: "alt",
				title: "title"
			}[step.engine];
			const actual = element.getAttribute(attr);
			return actual !== null && textMatches({
				actual,
				expected: step.value,
				exact: step.engine === "testId" ? true : step.exact
			});
		};
		return elements.filter((element) => {
			if (!matches(element)) return false;
			if (step.engine !== "text") return true;
			return ![...element.children, ...Array.from(element.shadowRoot?.children ?? [])].some((child) => {
				return matches(child);
			});
		});
	}
	function locatorForSelector(selector) {
		const css = selector.startsWith("css=") ? selector.slice(4) : selector;
		if (!selector.startsWith("role=")) return { steps: [{
			kind: "selector",
			engine: "css",
			value: css
		}] };
		const match = /^role=([\w-]+)(?:\[name=("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')(i|s)?\])?$/.exec(selector);
		if (!match) throw new FirefoxDomError({
			code: "invalid-request",
			message: "Unsupported role selector syntax; use role=button[name=\"Save\"] or getByRole()."
		});
		const quoted = match[2];
		const name = quoted === void 0 ? void 0 : quoted.startsWith("\"") ? JSON.parse(quoted) : quoted.slice(1, -1).replace(/\\(['\\])/g, "$1");
		return { steps: [{
			kind: "selector",
			engine: "role",
			value: match[1],
			name,
			exact: match[3] !== "i"
		}] };
	}
	function resolveLocator(options) {
		let scopes = options.elements ?? [options.root];
		let result = options.elements ?? [];
		for (const step of options.locator.steps) {
			if (step.kind === "selector") result = [...new Set(scopes.flatMap((root) => {
				return selectElements({
					root,
					step
				});
			}))];
			else if (step.kind === "nth") {
				const index = step.index < 0 ? result.length + step.index : step.index;
				result = result[index] ? [result[index]] : [];
			} else if (step.kind === "filter") result = result.filter((element) => {
				const text = elementText(element);
				if (step.hasText !== void 0 && !textMatches({
					actual: text,
					expected: step.hasText
				})) return false;
				if (step.hasNotText !== void 0 && textMatches({
					actual: text,
					expected: step.hasNotText
				})) return false;
				if (step.has && resolveLocator({
					root: element,
					locator: step.has
				}).length === 0) return false;
				if (step.hasNot && resolveLocator({
					root: element,
					locator: step.hasNot
				}).length !== 0) return false;
				return true;
			});
			else {
				const frames = scopes.flatMap((root) => {
					return resolveLocator({
						root,
						locator: locatorForSelector(step.selector)
					});
				});
				if (frames.length !== 1) throw new FirefoxDomError({ message: `Frame selector must match exactly one frame; matched ${frames.length}.` });
				const frame = frames[0];
				if (!["iframe", "frame"].includes(frame.localName)) throw new FirefoxDomError({ message: "frameLocator selector does not refer to a frame." });
				let document = null;
				try {
					document = frame.contentDocument;
				} catch {}
				if (!document) throw new FirefoxDomError({
					code: "unsupported-capability",
					message: "This Firefox DOM driver can enter same-origin frames. Cross-origin or sandboxed frames are inaccessible from the top document."
				});
				scopes = [document];
				result = [];
				continue;
			}
			scopes = result;
		}
		return result;
	}
	function strictElement(elements) {
		if (elements.length !== 1) throw new FirefoxDomError({ message: `Strict locator requires exactly one element; matched ${elements.length}. Refine the selector or use an explicit nth().` });
		return elements[0];
	}
	//#endregion
	//#region src/firefox-dom-frame.ts
	var EPSILON = 1e-6;
	function mapFramePoint(options) {
		const { point, quad, viewport } = options;
		if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < 0 || point.y < 0 || !Number.isFinite(viewport.width) || !Number.isFinite(viewport.height) || viewport.width <= 0 || viewport.height <= 0 || point.x >= viewport.width || point.y >= viewport.height) throw new FirefoxDomError({ message: "The prepared action point is outside the child frame viewport." });
		if (![
			quad.p1,
			quad.p2,
			quad.p3,
			quad.p4
		].flatMap((entry) => {
			return [entry.x, entry.y];
		}).every((entry) => {
			return Number.isFinite(entry);
		}) || Math.abs(quad.p1.y - quad.p2.y) > EPSILON || Math.abs(quad.p4.y - quad.p3.y) > EPSILON || Math.abs(quad.p1.x - quad.p4.x) > EPSILON || Math.abs(quad.p2.x - quad.p3.x) > EPSILON || quad.p2.x <= quad.p1.x || quad.p4.y <= quad.p1.y) throw new FirefoxDomError({
			code: "unsupported-capability",
			message: "Firefox DOM actions cannot safely map rotated, skewed, reflected, or perspective-transformed frames."
		});
		return {
			x: quad.p1.x + point.x * (quad.p2.x - quad.p1.x) / viewport.width,
			y: quad.p1.y + point.y * (quad.p4.y - quad.p1.y) / viewport.height
		};
	}
	function assertFrameTransform(options) {
		if (options.rotate && options.rotate !== "none" && !/^0(?:deg|grad|rad|turn)?$/.test(options.rotate) || options.perspective && options.perspective !== "none" || options.offsetPath && options.offsetPath !== "none") throw new FirefoxDomError({
			code: "unsupported-capability",
			message: "Firefox DOM frame actions require axis-aligned frames without rotation, motion paths, or perspective."
		});
		if (!options.transform || options.transform === "none") return;
		const matrix = /^matrix\(([^)]+)\)$/.exec(options.transform)?.[1].split(",").map((entry) => {
			return Number(entry.trim());
		});
		if (!matrix || matrix.length !== 6 || !matrix.every((entry) => {
			return Number.isFinite(entry);
		}) || matrix[0] <= 0 || matrix[3] <= 0 || Math.abs(matrix[1]) > EPSILON || Math.abs(matrix[2]) > EPSILON) throw new FirefoxDomError({
			code: "unsupported-capability",
			message: "Firefox DOM frame actions cannot map rotation, skew, reflection, or 3D transforms safely."
		});
	}
	var USED_LENGTH = /^(?:\d+|\d*\.\d+)px$/;
	function usedLengthPixels(options) {
		const value = options.value.trim();
		if (!USED_LENGTH.test(value)) throw new FirefoxDomError({
			code: "unsupported-capability",
			message: `Firefox frame actions without getBoxQuads need a resolvable used ${options.label}; got ${JSON.stringify(options.value)}.`
		});
		const pixels = Number.parseFloat(value);
		if (!Number.isFinite(pixels) || pixels < 0) throw new FirefoxDomError({
			code: "unsupported-capability",
			message: `Firefox frame actions without getBoxQuads need a finite non-negative ${options.label}.`
		});
		return pixels;
	}
	function isIdentityMatrix(value) {
		const normalized = value.trim();
		const matrix = /^matrix\(([^)]*)\)$/.exec(normalized);
		if (matrix) {
			const entries = matrix[1].split(",").map((entry) => {
				return Number(entry.trim());
			});
			return entries.length === 6 && entries[0] === 1 && entries[1] === 0 && entries[2] === 0 && entries[3] === 1 && entries[4] === 0 && entries[5] === 0;
		}
		const matrix3d = /^matrix3d\(([^)]*)\)$/.exec(normalized);
		if (matrix3d) {
			const identity = [
				1,
				0,
				0,
				0,
				0,
				1,
				0,
				0,
				0,
				0,
				1,
				0,
				0,
				0,
				0,
				1
			];
			const entries = matrix3d[1].split(",").map((entry) => {
				return Number(entry.trim());
			});
			return entries.length === 16 && entries.every((entry, index) => {
				return entry === identity[index];
			});
		}
		return false;
	}
	function isNeutralLengths(value) {
		const normalized = value.trim();
		if (normalized === "none") return true;
		const parts = normalized.split(/\s+/);
		return parts.length > 0 && parts.every((part) => {
			return /^0(?:px|%)?$/.test(part);
		});
	}
	function isNeutralScale(value) {
		const normalized = value.trim();
		if (normalized === "none") return true;
		const parts = normalized.split(/\s+/);
		return parts.length > 0 && parts.every((part) => {
			return part === "1";
		});
	}
	function isNeutralZoom(value) {
		const normalized = value.trim();
		if (normalized === "" || normalized === "normal") return true;
		if (normalized.endsWith("%")) return Number.parseFloat(normalized) === 100;
		return Number.parseFloat(normalized) === 1;
	}
	function assertStaticFrameTransform(options) {
		const transform = options.transform.trim();
		if (transform !== "" && transform !== "none" && !isIdentityMatrix(transform)) throw new FirefoxDomError({
			code: "unsupported-capability",
			message: "Firefox frame actions without getBoxQuads cannot prove an axis-aligned frame under a non-identity transform."
		});
		if (options.perspective && options.perspective !== "none") throw new FirefoxDomError({
			code: "unsupported-capability",
			message: "Firefox frame actions without getBoxQuads cannot map perspective transforms."
		});
		if (options.offsetPath && options.offsetPath !== "none") throw new FirefoxDomError({
			code: "unsupported-capability",
			message: "Firefox frame actions without getBoxQuads cannot map motion paths."
		});
		if (options.rotate && options.rotate !== "none" && !/^0(?:deg|grad|rad|turn)?$/.test(options.rotate.trim())) throw new FirefoxDomError({
			code: "unsupported-capability",
			message: "Firefox frame actions without getBoxQuads cannot map an independent rotation."
		});
		if (options.scale && !isNeutralScale(options.scale)) throw new FirefoxDomError({
			code: "unsupported-capability",
			message: "Firefox frame actions without getBoxQuads cannot map an independent scale."
		});
		if (options.translate && !isNeutralLengths(options.translate)) throw new FirefoxDomError({
			code: "unsupported-capability",
			message: "Firefox frame actions without getBoxQuads cannot map an independent translation."
		});
		if (options.zoom && !isNeutralZoom(options.zoom)) throw new FirefoxDomError({
			code: "unsupported-capability",
			message: "Firefox frame actions without getBoxQuads cannot map page zoom."
		});
	}
	function frameContentQuad(options) {
		const { box, client, border, padding } = options;
		if (![
			box.left,
			box.top,
			box.width,
			box.height
		].every((entry) => {
			return Number.isFinite(entry);
		}) || box.width <= 0 || box.height <= 0) throw new FirefoxDomError({
			code: "unsupported-capability",
			message: "Firefox frame actions without getBoxQuads require a finite, non-degenerate frame box."
		});
		if (client.left !== border.left || client.top !== border.top) throw new FirefoxDomError({
			code: "unsupported-capability",
			message: "Firefox frame actions without getBoxQuads cannot prove the frame border because the rounded client offset disagrees with the used border width."
		});
		if (box.width !== border.left + client.width + border.right || box.height !== border.top + client.height + border.bottom) throw new FirefoxDomError({
			code: "unsupported-capability",
			message: "Firefox frame actions without getBoxQuads cannot prove the frame content box because the border box, client box, and used borders disagree."
		});
		const contentWidth = client.width - padding.left - padding.right;
		const contentHeight = client.height - padding.top - padding.bottom;
		if (!(contentWidth > 0) || !(contentHeight > 0)) throw new FirefoxDomError({
			code: "unsupported-capability",
			message: "Firefox frame actions without getBoxQuads require a provable positive content box."
		});
		const left = box.left + border.left + padding.left;
		const top = box.top + border.top + padding.top;
		return {
			quad: {
				p1: {
					x: left,
					y: top
				},
				p2: {
					x: left + contentWidth,
					y: top
				},
				p3: {
					x: left + contentWidth,
					y: top + contentHeight
				},
				p4: {
					x: left,
					y: top + contentHeight
				}
			},
			viewport: {
				width: contentWidth,
				height: contentHeight
			}
		};
	}
	function untransformedFrameContentBox(options) {
		const { frame } = options;
		const view = frame.ownerDocument.defaultView;
		if (!view) throw new FirefoxDomError({ message: "The ancestor frame has no active parent document." });
		const rects = frame.getClientRects();
		if (rects.length !== 1) throw new FirefoxDomError({
			code: "unsupported-capability",
			message: "Firefox frame actions without getBoxQuads require a single unfragmented frame box."
		});
		const rect = rects[0];
		const style = view.getComputedStyle(frame);
		return frameContentQuad({
			box: {
				left: rect.left,
				top: rect.top,
				width: rect.width,
				height: rect.height
			},
			client: {
				left: frame.clientLeft,
				top: frame.clientTop,
				width: frame.clientWidth,
				height: frame.clientHeight
			},
			border: {
				left: usedLengthPixels({
					value: style.borderLeftWidth,
					label: "border-left-width"
				}),
				right: usedLengthPixels({
					value: style.borderRightWidth,
					label: "border-right-width"
				}),
				top: usedLengthPixels({
					value: style.borderTopWidth,
					label: "border-top-width"
				}),
				bottom: usedLengthPixels({
					value: style.borderBottomWidth,
					label: "border-bottom-width"
				})
			},
			padding: {
				left: usedLengthPixels({
					value: style.paddingLeft,
					label: "padding-left"
				}),
				right: usedLengthPixels({
					value: style.paddingRight,
					label: "padding-right"
				}),
				top: usedLengthPixels({
					value: style.paddingTop,
					label: "padding-top"
				}),
				bottom: usedLengthPixels({
					value: style.paddingBottom,
					label: "padding-bottom"
				})
			}
		});
	}
	function composedContains$1(options) {
		for (let current = options.element; current; current = composedParent(current)) if (current === options.ancestor) return true;
		return false;
	}
	function checkFramePoint(options) {
		const { frame } = options;
		if (!["iframe", "frame"].includes(frame.localName)) throw new FirefoxDomError({ message: "The frame selector does not identify an iframe or frame element." });
		if (!isVisible(frame)) throw new FirefoxDomError({ message: "The ancestor frame is detached or not visible." });
		const view = frame.ownerDocument.defaultView;
		if (!view) throw new FirefoxDomError({ message: "The ancestor frame has no active parent document." });
		const geometry = frame;
		let quad;
		let viewport;
		if (typeof geometry.getBoxQuads === "function") {
			for (let current = frame; current; current = composedParent(current)) {
				const style = view.getComputedStyle(current);
				assertFrameTransform({
					transform: style.transform,
					rotate: style.rotate,
					perspective: style.perspective,
					offsetPath: style.offsetPath
				});
			}
			const quads = geometry.getBoxQuads({ box: "content" });
			if (quads.length !== 1) throw new FirefoxDomError({
				code: "unsupported-capability",
				message: "The ancestor frame does not have exactly one content quad."
			});
			const style = view.getComputedStyle(frame);
			const paddingX = Number.parseFloat(style.paddingLeft || "0") + Number.parseFloat(style.paddingRight || "0");
			const paddingY = Number.parseFloat(style.paddingTop || "0") + Number.parseFloat(style.paddingBottom || "0");
			quad = quads[0];
			viewport = {
				width: frame.clientWidth - paddingX,
				height: frame.clientHeight - paddingY
			};
		} else {
			for (let current = frame; current; current = composedParent(current)) {
				const style = view.getComputedStyle(current);
				assertStaticFrameTransform({
					transform: style.transform,
					rotate: style.rotate,
					scale: style.scale,
					translate: style.translate,
					zoom: style.zoom,
					perspective: style.perspective,
					offsetPath: style.offsetPath
				});
			}
			const box = untransformedFrameContentBox({ frame });
			quad = box.quad;
			viewport = box.viewport;
		}
		const point = mapFramePoint({
			point: options.point,
			quad,
			viewport
		});
		if (point.x < 0 || point.y < 0 || point.x >= view.innerWidth || point.y >= view.innerHeight) throw new FirefoxDomError({ message: "The prepared action point is outside an ancestor frame viewport." });
		let hit = frame.ownerDocument.elementFromPoint(point.x, point.y);
		while (hit?.shadowRoot) {
			const inner = hit.shadowRoot.elementFromPoint(point.x, point.y);
			if (!inner || inner === hit) break;
			hit = inner;
		}
		if (!hit || !composedContains$1({
			ancestor: frame,
			element: hit
		})) throw new FirefoxDomError({ message: `The prepared action point is covered in an ancestor document by ${hit ? `<${hit.localName}>` : "another surface"}.` });
		return point;
	}
	//#endregion
	//#region src/firefox-dom-input.ts
	var IMPLICIT_SUBMIT_TYPES = new Set([
		"text",
		"search",
		"url",
		"tel",
		"email",
		"password",
		"date",
		"month",
		"week",
		"time",
		"datetime-local",
		"number"
	]);
	function controlForElement(element) {
		return element.localName === "label" ? element.control ?? element : element;
	}
	function focusElement(element) {
		const target = element;
		if (typeof target.focus !== "function") throw new FirefoxDomError({ message: "The selected element cannot receive focus." });
		target.focus({ preventScroll: true });
	}
	function elementActionPoint(element) {
		const rect = element.getBoundingClientRect();
		const view = element.ownerDocument.defaultView;
		if (!view) throw new FirefoxDomError({ message: "The selected document has no active window." });
		const left = Math.max(rect.left, 0);
		const top = Math.max(rect.top, 0);
		const right = Math.min(rect.right, view.innerWidth);
		const bottom = Math.min(rect.bottom, view.innerHeight);
		if (left >= right || top >= bottom) throw new FirefoxDomError({ message: "The selected element is outside the viewport." });
		return {
			x: (left + right) / 2,
			y: (top + bottom) / 2
		};
	}
	function composedContains(options) {
		for (let current = options.element; current; current = composedParent(current)) if (current === options.ancestor) return true;
		return false;
	}
	function assertActionable(options) {
		const { element } = options;
		if (!element.isConnected) throw new FirefoxDomError({ message: "The selected element is detached." });
		if (options.enabled !== false && isDisabled(element)) throw new FirefoxDomError({ message: "The selected element is disabled or inside an inert subtree." });
		if (options.editable && !isEditable(element)) throw new FirefoxDomError({ message: "The selected element is not editable." });
		if (!options.force && !isVisible(element)) throw new FirefoxDomError({ message: "The selected element is not visible." });
		if (!options.receivesEvents || options.force) return;
		let point = elementActionPoint(element);
		let hit = element.ownerDocument.elementFromPoint(point.x, point.y);
		while (hit?.shadowRoot) {
			const inner = hit.shadowRoot.elementFromPoint(point.x, point.y);
			if (!inner || inner === hit) break;
			hit = inner;
		}
		if (!hit || !composedContains({
			ancestor: element,
			element: hit
		})) throw new FirefoxDomError({ message: `The selected element is covered by ${hit ? `<${hit.localName}>` : "another surface"}.` });
		let frame = element.ownerDocument.defaultView?.frameElement;
		while (frame) {
			point = checkFramePoint({
				frame,
				point
			});
			frame = frame.ownerDocument.defaultView?.frameElement;
		}
	}
	function mouseEvent(options) {
		const { element, name } = options;
		const view = element.ownerDocument.defaultView;
		if (!view) throw new FirefoxDomError({ message: "The document has no active window." });
		const rect = element.getBoundingClientRect();
		const init = {
			bubbles: true,
			cancelable: true,
			composed: true,
			view,
			detail: options.detail ?? 1,
			button: 0,
			buttons: name.endsWith("down") ? 1 : 0,
			clientX: options.point?.x ?? rect.left + rect.width / 2,
			clientY: options.point?.y ?? rect.top + rect.height / 2
		};
		const event = name.startsWith("pointer") ? new view.PointerEvent(name, {
			...init,
			pointerId: 1,
			pointerType: "mouse",
			isPrimary: true
		}) : new view.MouseEvent(name, init);
		return element.dispatchEvent(event);
	}
	function clickElement(options) {
		const { element } = options;
		const count = options.double ? 2 : 1;
		for (let i = 0; i < count; i += 1) {
			mouseEvent({
				element,
				name: "pointerover",
				point: options.point
			});
			mouseEvent({
				element,
				name: "mouseover",
				point: options.point
			});
			const pointerAllowed = mouseEvent({
				element,
				name: "pointerdown",
				detail: i + 1,
				point: options.point
			});
			if (pointerAllowed && mouseEvent({
				element,
				name: "mousedown",
				detail: i + 1,
				point: options.point
			}) && typeof element.focus === "function") focusElement(element);
			mouseEvent({
				element,
				name: "pointerup",
				detail: i + 1,
				point: options.point
			});
			if (pointerAllowed) mouseEvent({
				element,
				name: "mouseup",
				detail: i + 1,
				point: options.point
			});
			if (typeof element.click === "function" && !options.double && !options.point) element.click();
			else mouseEvent({
				element,
				name: "click",
				detail: i + 1,
				point: options.point
			});
		}
		if (options.double) mouseEvent({
			element,
			name: "dblclick",
			detail: 2,
			point: options.point
		});
	}
	function hoverElement(options) {
		mouseEvent({
			...options,
			name: "pointerover"
		});
		mouseEvent({
			...options,
			name: "mouseover"
		});
		mouseEvent({
			...options,
			name: "pointermove"
		});
		mouseEvent({
			...options,
			name: "mousemove"
		});
	}
	function inputEvent(options) {
		const view = options.element.ownerDocument.defaultView;
		if (!view) throw new FirefoxDomError({ message: "The document has no active window." });
		return options.element.dispatchEvent(new view.InputEvent(options.name, {
			bubbles: true,
			composed: true,
			cancelable: options.name === "beforeinput",
			data: options.data,
			inputType: options.inputType
		}));
	}
	function setNativeValue(options) {
		const view = options.element.ownerDocument.defaultView;
		const prototype = options.element.localName === "textarea" ? view?.HTMLTextAreaElement.prototype : view?.HTMLInputElement.prototype;
		const setter = prototype && Object.getOwnPropertyDescriptor(prototype, "value")?.set;
		if (!setter) throw new FirefoxDomError({ message: "The native input value setter is unavailable." });
		setter.call(options.element, options.value);
	}
	function fillElement(options) {
		const element = controlForElement(options.element);
		if (!isEditable(element)) throw new FirefoxDomError({ message: "fill requires an enabled input, textarea, or contenteditable element." });
		focusElement(element);
		if (!inputEvent({
			element,
			name: "beforeinput",
			data: options.value,
			inputType: "insertReplacementText"
		})) return;
		if (element.localName === "input" || element.localName === "textarea") {
			setNativeValue({
				element,
				value: options.value
			});
			if (element.value !== options.value) throw new FirefoxDomError({ message: "The input rejected or sanitized the supplied value; use a value appropriate for its input type." });
		} else {
			element.replaceChildren(element.ownerDocument.createTextNode(options.value));
			const selection = element.ownerDocument.getSelection();
			const range = element.ownerDocument.createRange();
			range.selectNodeContents(element);
			range.collapse(false);
			selection?.removeAllRanges();
			selection?.addRange(range);
		}
		inputEvent({
			element,
			name: "input",
			data: options.value,
			inputType: "insertReplacementText"
		});
		const view = element.ownerDocument.defaultView;
		if (view) element.dispatchEvent(new view.Event("change", { bubbles: true }));
	}
	function checkedState(element) {
		const target = controlForElement(element);
		if (target.localName === "input" && ["checkbox", "radio"].includes(target.type)) return target.checked;
		const checked = target.getAttribute("aria-checked");
		if (checked === "true" || checked === "false") return checked === "true";
		throw new FirefoxDomError({ message: "The selected element is not a checkbox or radio control." });
	}
	function setChecked(options) {
		const element = controlForElement(options.element);
		if (checkedState(element) === options.checked) return;
		if (element.localName === "input" && element.type === "radio" && !options.checked) throw new FirefoxDomError({ message: "A radio button cannot be unchecked by clicking it." });
		clickElement({
			element,
			point: options.point
		});
		if (checkedState(element) !== options.checked) throw new FirefoxDomError({ message: "The DOM click did not produce the requested checked state; this control may require native browser input." });
	}
	function selectOptions(options) {
		const element = controlForElement(options.element);
		if (element.localName !== "select") throw new FirefoxDomError({ message: "selectOption requires a select element." });
		const select = element;
		const wanted = options.values.map((value) => {
			const option = Array.from(select.options).find((entry, index) => {
				if (typeof value === "string") return entry.value === value;
				return (value.value === void 0 || entry.value === value.value) && (value.label === void 0 || entry.label === value.label) && (value.index === void 0 || index === value.index);
			});
			if (!option) throw new FirefoxDomError({ message: `No option matches ${JSON.stringify(value)}.` });
			if (isDisabled(option)) throw new FirefoxDomError({ message: "The selected option is disabled." });
			return option;
		});
		if (!select.multiple && wanted.length > 1) throw new FirefoxDomError({ message: "A single select cannot select multiple options." });
		for (const option of select.options) option.selected = wanted.includes(option);
		if (wanted.length === 0) select.selectedIndex = -1;
		const view = element.ownerDocument.defaultView;
		if (view) {
			select.dispatchEvent(new view.Event("input", {
				bubbles: true,
				composed: true
			}));
			select.dispatchEvent(new view.Event("change", { bubbles: true }));
		}
		return Array.from(select.selectedOptions).map((option) => {
			return option.value;
		});
	}
	function replaceSelection(options) {
		const { element, text } = options;
		if (!isEditable(element)) return;
		const inputType = options.direction ? `deleteContent${options.direction === "backward" ? "Backward" : "Forward"}` : "insertText";
		if (!inputEvent({
			element,
			name: "beforeinput",
			data: text || null,
			inputType
		})) return;
		if (element.localName === "input" || element.localName === "textarea") {
			const input = element;
			if (input.selectionStart === null || input.selectionEnd === null) throw new FirefoxDomError({
				code: "unsupported-capability",
				message: "press/type editing requires a text control with a selection range; use fill for this input type."
			});
			let start = input.selectionStart;
			let end = input.selectionEnd;
			if (start === end && options.direction === "backward") start = Math.max(0, start - 1);
			if (start === end && options.direction === "forward") end = Math.min(input.value.length, end + 1);
			setNativeValue({
				element: input,
				value: input.value.slice(0, start) + text + input.value.slice(end)
			});
			input.setSelectionRange(start + text.length, start + text.length);
		} else {
			const selection = element.ownerDocument.getSelection();
			if (!selection || selection.rangeCount === 0) throw new FirefoxDomError({ message: "The contenteditable element has no selection." });
			const range = selection.getRangeAt(0);
			if (!element.contains(range.commonAncestorContainer)) throw new FirefoxDomError({ message: "The current selection is outside the contenteditable element." });
			if (range.collapsed && options.direction) {
				if (range.startContainer.nodeType !== 3) throw new FirefoxDomError({
					code: "unsupported-capability",
					message: "Deleting across contenteditable element boundaries requires native editing; select the desired text or use fill."
				});
				if (options.direction === "backward" && range.startOffset > 0) range.setStart(range.startContainer, range.startOffset - 1);
				if (options.direction === "forward" && range.endOffset < (range.endContainer.textContent?.length ?? 0)) range.setEnd(range.endContainer, range.endOffset + 1);
			}
			range.deleteContents();
			if (text) {
				const node = element.ownerDocument.createTextNode(text);
				range.insertNode(node);
				range.setStartAfter(node);
			}
			range.collapse(true);
			selection.removeAllRanges();
			selection.addRange(range);
		}
		inputEvent({
			element,
			name: "input",
			data: text || null,
			inputType
		});
	}
	function pressKey(options) {
		const element = controlForElement(options.element);
		const view = element.ownerDocument.defaultView;
		if (!view) throw new FirefoxDomError({ message: "The document has no active window." });
		const parts = options.key.split("+");
		const key = parts.pop() || "+";
		const modifiers = new Set(parts);
		const ctrlKey = modifiers.has("Control") || modifiers.has("ControlOrMeta") && !/Mac/.test(view.navigator.platform);
		const metaKey = modifiers.has("Meta") || modifiers.has("ControlOrMeta") && /Mac/.test(view.navigator.platform);
		const shiftKey = modifiers.has("Shift");
		const altKey = modifiers.has("Alt");
		const normalizedKey = key === "Space" ? " " : key;
		if ([
			"F1",
			"F2",
			"F3",
			"F4",
			"F5",
			"F6",
			"F7",
			"F8",
			"F9",
			"F10",
			"F11",
			"F12"
		].includes(key) || (ctrlKey || metaKey) && /^(c|v|x|l|r|t|w|n)$/i.test(key)) throw new FirefoxDomError({
			code: "unsupported-capability",
			message: "Ordinary Firefox extensions cannot send native browser shortcuts or access the clipboard through synthetic key events."
		});
		focusElement(element);
		const init = {
			key: normalizedKey,
			ctrlKey,
			metaKey,
			shiftKey,
			altKey,
			bubbles: true,
			cancelable: true,
			composed: true
		};
		if (element.dispatchEvent(new view.KeyboardEvent("keydown", init))) {
			if ((ctrlKey || metaKey) && key.toLowerCase() === "a") {
				if (element.localName === "input" || element.localName === "textarea") element.select();
				else if (isEditable(element)) {
					const range = element.ownerDocument.createRange();
					range.selectNodeContents(element);
					const selection = element.ownerDocument.getSelection();
					selection?.removeAllRanges();
					selection?.addRange(range);
				}
			} else if (key === "Backspace" || key === "Delete") replaceSelection({
				element,
				text: "",
				direction: key === "Backspace" ? "backward" : "forward"
			});
			else if (key === "Enter") {
				if (element.localName === "textarea" || isEditable(element) && !["input", "textarea"].includes(element.localName)) replaceSelection({
					element,
					text: "\n"
				});
				else if (element.matches("button,a[href],input[type=submit],input[type=button],input[type=reset],input[type=image]")) clickElement({ element });
				else if (element.localName === "input" && IMPLICIT_SUBMIT_TYPES.has(element.type)) {
					const form = element.form;
					const submitter = form && Array.from(form.elements).find((control) => {
						return control.localName === "button" && control.type === "submit" || control.localName === "input" && ["submit", "image"].includes(control.type);
					});
					if (submitter) {
						if (!isDisabled(submitter)) clickElement({ element: submitter });
					} else if (form) {
						if (Array.from(form.elements).filter((control) => {
							return control.localName === "input" && IMPLICIT_SUBMIT_TYPES.has(control.type);
						}).length === 1) form.requestSubmit();
					}
				}
			} else if (normalizedKey === " " && element.matches("button,input[type=checkbox],input[type=radio]")) clickElement({ element });
			else if (key === "Tab") {
				const candidates = Array.from(element.ownerDocument.querySelectorAll("a[href],button,input,select,textarea,[tabindex],[contenteditable=true]")).filter((candidate) => {
					return candidate.tabIndex >= 0 && !isDisabled(candidate) && isVisible(candidate);
				});
				candidates.sort((left, right) => {
					return (left.tabIndex || Infinity) - (right.tabIndex || Infinity);
				});
				const target = candidates[candidates.indexOf(element) + (shiftKey ? -1 : 1)];
				if (!target) throw new FirefoxDomError({
					code: "unsupported-capability",
					message: "Synthetic Tab cannot move focus into browser chrome or another browsing context."
				});
				focusElement(target);
			} else if ([
				"ArrowLeft",
				"ArrowRight",
				"Home",
				"End"
			].includes(key) && (element.localName === "input" || element.localName === "textarea")) {
				const input = element;
				const start = input.selectionStart;
				const end = input.selectionEnd;
				if (start !== null && end !== null) {
					const next = key === "Home" ? 0 : key === "End" ? input.value.length : key === "ArrowLeft" ? Math.max(0, start - 1) : Math.min(input.value.length, end + 1);
					input.setSelectionRange(shiftKey ? Math.min(start, next) : next, shiftKey ? Math.max(end, next) : next);
				}
			} else if ([...normalizedKey].length === 1 && !ctrlKey && !metaKey && !altKey) {
				if (element.dispatchEvent(new view.KeyboardEvent("keypress", init))) replaceSelection({
					element,
					text: normalizedKey
				});
			}
		}
		element.dispatchEvent(new view.KeyboardEvent("keyup", init));
	}
	//#endregion
	//#region src/firefox-dom.ts
	var MAX_SNAPSHOT_LINES = 500;
	var MAX_SNAPSHOT_CHARS = 6e4;
	/** Budget for an evaluated or locator read value: a selection of fields, never a whole document. */
	var MAX_JSON_CHARS = 1e6;
	/**
	* The `page.content` read is not an evaluation: it is the serialized document
	* the extraction pipeline parses, and a real long-form page (an article on
	* en.wikipedia.org, for example) serializes to 1-3 MB of markup, past the
	* generic 1 MB guard. This is a self-imposed guard, not a platform limit, so the
	* read gets its own budget derived from the narrowest downstream bound instead
	* of from taste:
	*
	* - 6,000,000 characters of ASCII-dominant markup serialize to about 6 MiB of
	*   UTF-8, which fits inside the 8 MiB worker<->pool IPC frame that
	*   firefox-executor-protocol.ts enforces on this very response;
	* - the extension IPC path is not the constraint: neither
	*   userScripts.execute nor runtime.sendMessage/onUserScriptMessage documents a
	*   hard message size limit (both move structured clones), and community
	*   measurements put the practical Firefox extension IPC ceiling near 30 MB;
	* - a persisted extraction keeps its own 2 MB text budget downstream, so a
	*   wider read cannot widen what one extraction hands over.
	*
	* The guard compares JSON string length, so a page whose markup is mostly
	* non-ASCII is still measured by characters rather than by bytes; such a page
	* reaches the byte-bounded IPC frame check instead of this one.
	*
	* Exported so the boundary tests can pin the serialized-document budget.
	*/
	var MAX_CONTENT_JSON_CHARS = 6e6;
	var INTERACTIVE_ROLES = new Set([
		"button",
		"checkbox",
		"combobox",
		"link",
		"listbox",
		"menuitem",
		"menuitemcheckbox",
		"menuitemradio",
		"option",
		"radio",
		"scrollbar",
		"searchbox",
		"slider",
		"spinbutton",
		"switch",
		"tab",
		"textbox",
		"treeitem"
	]);
	var READ_ACTIONS = new Set([
		"count",
		"textContent",
		"innerText",
		"innerHTML",
		"inputValue",
		"getAttribute",
		"allTextContents",
		"allInnerTexts",
		"isVisible",
		"isHidden",
		"isEnabled",
		"isDisabled",
		"isEditable",
		"isChecked",
		"boundingBox",
		"waitFor"
	]);
	/** The wider budget the serialized-document read gets; every other command keeps `MAX_JSON_CHARS`. */
	function jsonBudgetFor(command) {
		return command.method === "page" && command.action === "content" ? MAX_CONTENT_JSON_CHARS : MAX_JSON_CHARS;
	}
	function browserJson(value, maxChars = MAX_JSON_CHARS) {
		const seen = /* @__PURE__ */ new Set();
		const convert = (current, depth) => {
			if (depth > 64) throw new FirefoxDomError({ message: "The returned value exceeds the JSON nesting limit." });
			if (current === null || typeof current === "string" || typeof current === "boolean") return current;
			if (typeof current === "number" && Number.isFinite(current)) return current;
			if (typeof current !== "object") throw new FirefoxDomError({ message: "The evaluation result must be JSON: use an explicit return with a finite number, string, boolean, null, array, or plain object." });
			if (seen.has(current)) throw new FirefoxDomError({ message: "The returned value contains a circular reference." });
			seen.add(current);
			try {
				if (Array.isArray(current)) return current.map((entry) => {
					return convert(entry, depth + 1);
				});
				const prototype = Object.getPrototypeOf(current);
				if (Object.prototype.toString.call(current) !== "[object Object]" || prototype !== null && Object.getPrototypeOf(prototype) !== null) throw new FirefoxDomError({ message: "DOM nodes and class instances cannot be returned; select explicit JSON fields." });
				const result = Object.create(null);
				for (const [key, entry] of Object.entries(current)) result[key] = convert(entry, depth + 1);
				return result;
			} finally {
				seen.delete(current);
			}
		};
		const result = convert(value, 0);
		if (JSON.stringify(result).length > maxChars) throw new FirefoxDomError({ message: `The returned JSON exceeds ${jsonBudgetLabel({ maxChars })}; return a smaller selection of fields.` });
		return result;
	}
	/** Name a budget the way it is derived: whole decimal megabytes, or its exact length when it is not one. */
	function jsonBudgetLabel({ maxChars }) {
		return maxChars % 1e6 === 0 ? `${maxChars / 1e6} MB` : `${maxChars} characters`;
	}
	function stringArg(options) {
		const value = options.args[options.index ?? 0];
		if (typeof value !== "string") throw new FirefoxDomError({
			code: "invalid-request",
			message: `${options.name} must be a string.`
		});
		return value;
	}
	function actionOptions(options) {
		const value = options.args[options.index];
		if (value === void 0) return {};
		if (value === null || typeof value !== "object" || Array.isArray(value)) throw new FirefoxDomError({
			code: "invalid-request",
			message: "Action options must be an object."
		});
		const result = {};
		for (const [key, entry] of Object.entries(value)) if (key === "timeout" || key === "delay") {
			if (typeof entry !== "number" || !Number.isFinite(entry) || entry < 0) throw new FirefoxDomError({
				code: "invalid-request",
				message: `${key} must be a finite, non-negative number.`
			});
			result[key] = entry;
		} else if (key === "force" || key === "trial") {
			if (typeof entry !== "boolean") throw new FirefoxDomError({
				code: "invalid-request",
				message: `${key} must be boolean.`
			});
			result[key] = entry;
		} else if (key === "noWaitAfter" && typeof entry === "boolean") {} else if (key === "button" && entry === "left" || key === "clickCount" && entry === 1) {} else throw new FirefoxDomError({
			code: "unsupported-capability",
			message: `Firefox DOM input does not implement the ${key} action option.`
		});
		return result;
	}
	function createFirefoxDomDriver(document) {
		const view = document.defaultView;
		if (!view) throw new FirefoxDomError({ message: "The document has no active window." });
		const randomId = () => {
			const bytes = new Uint8Array(16);
			view.crypto.getRandomValues(bytes);
			bytes[6] = bytes[6] & 15 | 64;
			bytes[8] = bytes[8] & 63 | 128;
			const hex = Array.from(bytes, (byte) => {
				return byte.toString(16).padStart(2, "0");
			}).join("");
			return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
		};
		const documentId = randomId();
		const active = /* @__PURE__ */ new Map();
		const cancelled = /* @__PURE__ */ new Set();
		const observers = /* @__PURE__ */ new Map();
		const cleanups = [];
		const overlayNodes = /* @__PURE__ */ new WeakSet();
		const logs = [];
		const preparations = /* @__PURE__ */ new Map();
		let binding;
		let snapshot;
		let lastInvalidation;
		let overlay;
		let disposed = false;
		let consoleAvailable = false;
		const invalidate = (reason) => {
			if (snapshot) lastInvalidation = {
				snapshotId: snapshot.id,
				reason
			};
			snapshot = void 0;
			preparations.clear();
		};
		const checkActive = (execution) => {
			if (execution.signal.aborted) throw new FirefoxDomError({
				code: "cancelled",
				message: "The Firefox DOM request was cancelled; no further action will start."
			});
			if (Date.now() >= execution.deadline) throw new FirefoxDomError({
				code: "timeout",
				message: "The Firefox DOM request reached its deadline."
			});
		};
		const mutationIsOurs = (mutation) => {
			if (overlayNodes.has(mutation.target)) return true;
			if (mutation.type !== "childList") return false;
			const nodes = [...mutation.addedNodes, ...mutation.removedNodes];
			return nodes.length > 0 && nodes.every((node) => {
				return overlayNodes.has(node);
			});
		};
		const observe = (root) => {
			if (observers.has(root)) return;
			const observer = new view.MutationObserver((mutations) => {
				if (mutations.some((mutation) => {
					return !mutationIsOurs(mutation);
				})) invalidate("dom-mutation");
			});
			observer.observe(root, {
				subtree: true,
				childList: true,
				characterData: true,
				attributes: true
			});
			observers.set(root, observer);
		};
		const flushMutations = () => {
			for (const observer of observers.values()) if (observer.takeRecords().some((mutation) => {
				return !mutationIsOurs(mutation);
			})) invalidate("dom-mutation");
			if (snapshot && snapshot.url !== document.URL) invalidate("navigation");
		};
		observe(document);
		const recordLog = (line) => {
			logs.push(`${(/* @__PURE__ */ new Date()).toISOString()} ${line.slice(0, 4e3)}`);
			if (logs.length > 500) logs.splice(0, logs.length - 500);
		};
		const formatLogValue = (value) => {
			if (typeof value === "string") return value;
			try {
				return JSON.stringify(value)?.slice(0, 4e3) ?? String(value);
			} catch {
				return "[unserializable value]";
			}
		};
		const onError = (event) => {
			recordLog(`[error] ${event.message} ${event.filename}:${event.lineno}:${event.colno}`);
		};
		const onRejection = (event) => {
			recordLog(`[unhandledrejection] ${formatLogValue(event.reason)}`);
		};
		view.addEventListener("error", onError);
		view.addEventListener("unhandledrejection", onRejection);
		const onNavigation = () => {
			invalidate("navigation");
		};
		view.addEventListener("pagehide", onNavigation);
		view.addEventListener("popstate", onNavigation);
		view.addEventListener("hashchange", onNavigation);
		cleanups.push(() => {
			view.removeEventListener("error", onError);
			view.removeEventListener("unhandledrejection", onRejection);
			view.removeEventListener("pagehide", onNavigation);
			view.removeEventListener("popstate", onNavigation);
			view.removeEventListener("hashchange", onNavigation);
		});
		const pageView = view.wrappedJSObject;
		if (pageView && typeof exportFunction === "function") for (const method of [
			"log",
			"info",
			"warn",
			"error",
			"debug"
		]) try {
			const original = pageView.console[method];
			const wrapped = exportFunction((...args) => {
				try {
					recordLog(`[console.${method}] ${args.map(formatLogValue).join(" ")}`);
				} catch {}
				return Reflect.apply(original, pageView.console, args);
			}, pageView.console);
			pageView.console[method] = wrapped;
			consoleAvailable = true;
			cleanups.push(() => {
				if (pageView.console[method] === wrapped) pageView.console[method] = original;
			});
		} catch {}
		const pause = async (options) => {
			checkActive(options.execution);
			const delay = Math.min(options.delay ?? 40, Math.max(0, options.execution.deadline - Date.now()));
			await new Promise((resolve) => {
				const done = () => {
					view.clearTimeout(timer);
					options.execution.signal.removeEventListener("abort", done);
					resolve();
				};
				const timer = view.setTimeout(done, delay);
				options.execution.signal.addEventListener("abort", done, { once: true });
			});
			checkActive(options.execution);
		};
		const startAction = (options) => {
			checkActive(options.execution);
			options.execution.started = true;
			invalidate(options.reason ?? "action");
		};
		const snapshotDocumentId = (snapshotId) => {
			return /^firefox:([^:]+):/.exec(snapshotId)?.[1];
		};
		const staleRefReason = (options) => {
			const requested = options.snapshotId;
			if (!requested) return "missing-snapshot-id";
			const requestedDocumentId = snapshotDocumentId(requested);
			if (requestedDocumentId !== void 0 && requestedDocumentId !== documentId) return "different-document";
			if (!snapshot || snapshot.id !== requested) {
				if (lastInvalidation?.snapshotId !== requested) return "unknown";
				return lastInvalidation.reason === "snapshot-replaced" ? "snapshot-replaced" : `invalidated:${lastInvalidation.reason}`;
			}
			const entry = snapshot.refs.get(options.ref);
			if (!entry) return "ref-not-in-snapshot";
			if (!entry.element.isConnected) return "element-detached";
			let currentDocument;
			try {
				currentDocument = entry.element.ownerDocument.defaultView?.document;
			} catch {}
			return currentDocument === entry.element.ownerDocument ? void 0 : "element-document-changed";
		};
		const resolveRef = (options) => {
			const selector = options.selector.trim();
			const ref = selector.startsWith("@") ? selector.slice(1) : selector.startsWith("aria-ref=") ? selector.slice(9) : null;
			if (ref === null) return null;
			flushMutations();
			const reason = staleRefReason({
				ref,
				snapshotId: options.snapshotId
			});
			if (reason !== void 0) throw new FirefoxDomError({
				code: "stale-snapshot",
				message: `Snapshot ref ${selector} is missing or stale (reason: ${reason}). Take a fresh snapshot and pass its snapshotId with a ref shown in that snapshot.`
			});
			return [snapshot.refs.get(ref).element];
		};
		const locate = (options) => {
			return resolveRef(options) ?? resolveLocator({
				root: document,
				locator: locatorForSelector(options.selector)
			});
		};
		const resolveProgram = (locator) => {
			const first = locator.steps[0];
			if (first?.kind === "selector" && first.engine === "css") {
				const refs = resolveRef({
					selector: first.value,
					snapshotId: locator.snapshotId
				});
				if (refs) return resolveLocator({
					root: document,
					locator: { steps: locator.steps.slice(1) },
					elements: refs
				});
			}
			return resolveLocator({
				root: document,
				locator
			});
		};
		const takeSnapshot = (command) => {
			flushMutations();
			const roots = command.selector ? [strictElement(locate({ selector: command.selector }))] : [document.body ?? document.documentElement];
			const lines = [];
			const visited = /* @__PURE__ */ new Set();
			let count = 0;
			const visit = (options) => {
				if (visited.has(options.node) || lines.length >= MAX_SNAPSHOT_LINES || count >= 2e4) return;
				visited.add(options.node);
				count += 1;
				if (options.node.nodeType === 3) {
					const text = normalizeText(options.node.textContent ?? "");
					if (text && (!command.interactiveOnly || command.full)) lines.push({ text: `${"  ".repeat(Math.min(options.depth, 16))}- text: ${JSON.stringify(text.slice(0, 2e3))}` });
					return;
				}
				if (options.node.nodeType !== 1) return;
				const element = options.node;
				if (overlayNodes.has(element) || !ariaVisible(element) || [
					"script",
					"style",
					"noscript",
					"template",
					"head"
				].includes(element.localName)) return;
				const role = elementRole(element);
				const name = accessibleName(element).slice(0, 2e3);
				let depth = options.depth;
				if (role && role !== "none" && role !== "presentation" && (!command.interactiveOnly || command.full || INTERACTIVE_ROLES.has(role))) {
					const ref = `e${lines.length + 1}`;
					const entry = {
						ref,
						role,
						name,
						element
					};
					const states = [];
					if (isDisabled(element)) states.push("disabled");
					if (element.getAttribute("aria-expanded") !== null) states.push(`expanded=${element.getAttribute("aria-expanded")}`);
					if (element.getAttribute("aria-checked") !== null) states.push(`checked=${element.getAttribute("aria-checked")}`);
					else if (element.matches("input[type=checkbox],input[type=radio]")) states.push(`checked=${element.checked}`);
					if (element.localName === "input" && element.type !== "password" || element.localName === "textarea") states.push(`value=${JSON.stringify(element.value.slice(0, 2e3))}`);
					lines.push({
						text: `${"  ".repeat(Math.min(depth, 16))}- ${role}${name ? ` ${JSON.stringify(name.slice(0, 2e3))}` : ""} [ref=${ref}]${states.map((state) => {
							return ` [${state}]`;
						}).join("")}`,
						ref: entry
					});
					depth += 1;
				}
				if (element.shadowRoot) {
					observe(element.shadowRoot);
					for (const child of element.shadowRoot.childNodes) visit({
						node: child,
						depth
					});
				} else if (element.localName === "slot" && element.assignedNodes().length) for (const child of element.assignedNodes({ flatten: true })) visit({
					node: child,
					depth
				});
				else for (const child of element.childNodes) visit({
					node: child,
					depth
				});
				if (element.localName === "iframe" || element.localName === "frame") {
					let childDocument = null;
					try {
						childDocument = element.contentDocument;
					} catch {}
					if (childDocument?.documentElement) {
						observe(childDocument);
						visit({
							node: childDocument.documentElement,
							depth: depth + 1
						});
					} else lines.push({ text: `${"  ".repeat(Math.min(depth, 16))}- iframe [cross-origin or sandboxed content unavailable]` });
				}
			};
			for (const root of roots) visit({
				node: root,
				depth: 0
			});
			const selected = command.search ? lines.filter((line) => {
				return line.text.toLowerCase().includes(command.search.toLowerCase());
			}) : lines;
			const refs = /* @__PURE__ */ new Map();
			const output = [];
			let chars = 0;
			for (const line of selected) {
				if (chars + line.text.length > MAX_SNAPSHOT_CHARS) break;
				output.push(line.text);
				chars += line.text.length + 1;
				if (line.ref) refs.set(line.ref.ref, line.ref);
			}
			if (count >= 2e4 || lines.length >= MAX_SNAPSHOT_LINES || output.length < selected.length) output.push("[Snapshot truncated; narrow selector/search to inspect additional content.]");
			if (snapshot) lastInvalidation = {
				snapshotId: snapshot.id,
				reason: "snapshot-replaced"
			};
			snapshot = {
				id: `firefox:${documentId}:${randomId()}`,
				refs,
				url: document.URL
			};
			return {
				text: output.join("\n") || "(No matching accessible content.)",
				snapshotId: snapshot.id,
				value: {
					refs: [...refs.values()].map((entry) => {
						return {
							ref: entry.ref,
							role: entry.role,
							name: entry.name
						};
					}),
					snapshotMode: "dom-aria"
				}
			};
		};
		const prepareScreenshot = (command) => {
			overlay?.remove();
			overlay = void 0;
			const width = Math.max(document.documentElement.scrollWidth, document.body?.scrollWidth ?? 0, view.innerWidth);
			const height = Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0, view.innerHeight);
			const result = command.labels ? takeSnapshot({
				method: "snapshot",
				interactiveOnly: true
			}) : {};
			if (command.labels && snapshot) {
				overlay = document.createElement("div");
				overlayNodes.add(overlay);
				overlay.setAttribute("aria-hidden", "true");
				overlay.style.cssText = "position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;z-index:2147483647;";
				for (const entry of snapshot.refs.values()) {
					const rect = entry.element.getBoundingClientRect();
					if (entry.element.ownerDocument !== document || rect.width <= 0 || rect.height <= 0) continue;
					if (!command.fullPage && (rect.bottom < 0 || rect.top > view.innerHeight || rect.right < 0 || rect.left > view.innerWidth)) continue;
					const label = document.createElement("span");
					overlayNodes.add(label);
					label.textContent = entry.ref;
					label.style.cssText = `position:absolute;left:${Math.max(0, rect.left + view.scrollX)}px;top:${Math.max(0, rect.top + view.scrollY)}px;background:#ffe500;color:#111;font:700 12px/16px monospace;border:1px solid #111;border-radius:2px;padding:0 2px;white-space:nowrap;pointer-events:none;`;
					overlay.append(label);
				}
				document.documentElement.append(overlay);
			}
			return {
				...result,
				value: {
					width,
					height,
					viewportWidth: view.innerWidth,
					viewportHeight: view.innerHeight,
					scrollX: view.scrollX,
					scrollY: view.scrollY,
					devicePixelRatio: view.devicePixelRatio
				}
			};
		};
		const waitElement = async (options) => {
			let lastError;
			while (true) {
				checkActive(options.execution);
				const elements = options.resolve();
				if (elements.length > 1) return strictElement(elements);
				if (elements.length === 1) try {
					if (options.actionable) assertActionable({
						element: options.retargetControl ? controlForElement(elements[0]) : elements[0],
						editable: options.editable,
						enabled: options.enabled,
						force: options.force
					});
					return elements[0];
				} catch (error) {
					lastError = error;
				}
				try {
					await pause({ execution: options.execution });
				} catch (error) {
					if (lastError instanceof Error && !options.execution.signal.aborted) throw new FirefoxDomError({
						code: "timeout",
						message: lastError.message
					});
					throw error;
				}
			}
		};
		const performLocator = async (options) => {
			const { action, args, execution } = options;
			const signature = JSON.stringify({
				locator: options.locator,
				action,
				args
			});
			let prepared;
			if (options.preparationId) {
				prepared = preparations.get(options.preparationId);
				preparations.delete(options.preparationId);
				if (!prepared || prepared.expiresAt <= Date.now() || prepared.requestId !== execution.request.requestId || prepared.signature !== signature || !options.expectedPoint || options.expectedPoint.x !== prepared.point.x || options.expectedPoint.y !== prepared.point.y) throw new FirefoxDomError({ message: "The prepared Firefox frame action is expired, stale, or belongs to another request." });
			}
			if (options.expectedPoint && !prepared) throw new FirefoxDomError({
				code: "invalid-request",
				message: "A checked frame action point requires its preparationId."
			});
			if (options.prepareOnly && READ_ACTIONS.has(action)) throw new FirefoxDomError({
				code: "invalid-request",
				message: "Frame action preparation requires an input or focus action."
			});
			const first = options.locator.steps[0];
			const referenceProgram = first?.kind === "selector" && first.engine === "css" && (first.value.startsWith("@") || first.value.startsWith("aria-ref="));
			const resolve = options.resolve ?? (() => {
				if (prepared && referenceProgram) return [prepared.element];
				return resolveProgram(options.locator);
			});
			if (action === "count") return { value: resolve().length };
			if (action === "allTextContents" || action === "allInnerTexts") return { value: resolve().map((element) => {
				return action === "allTextContents" ? element.textContent ?? "" : element.innerText ?? element.textContent ?? "";
			}) };
			if (action === "isVisible" || action === "isHidden") {
				const elements = resolve();
				const visible = elements.length > 0 && isVisible(strictElement(elements));
				return { value: action === "isVisible" ? visible : !visible };
			}
			if (action === "waitFor") {
				const value = args[0];
				if (value !== void 0 && (value === null || typeof value !== "object" || Array.isArray(value))) throw new FirefoxDomError({
					code: "invalid-request",
					message: "waitFor options must be an object."
				});
				const object = value;
				const state = object?.state ?? "visible";
				if (![
					"attached",
					"detached",
					"visible",
					"hidden"
				].includes(String(state))) throw new FirefoxDomError({
					code: "invalid-request",
					message: "waitFor state must be attached, detached, visible, or hidden."
				});
				if (typeof object?.timeout === "number" && object.timeout > 0) execution.deadline = Math.min(execution.deadline, Date.now() + object.timeout);
				while (true) {
					checkActive(execution);
					const elements = resolve();
					const element = elements.length ? strictElement(elements) : void 0;
					const visible = element !== void 0 && isVisible(element);
					if (state === "attached" && element || state === "detached" && !element || state === "visible" && visible || state === "hidden" && !visible) return { value: null };
					await pause({ execution });
				}
			}
			const settings = actionOptions({
				args,
				index: [
					"fill",
					"type",
					"press",
					"setChecked",
					"selectOption",
					"getAttribute"
				].includes(action) ? 1 : 0
			});
			if (settings.timeout && settings.timeout > 0) execution.deadline = Math.min(execution.deadline, Date.now() + settings.timeout);
			const mutating = !READ_ACTIONS.has(action);
			const retargetControl = ![
				"click",
				"dblclick",
				"hover",
				"scrollIntoViewIfNeeded"
			].includes(action);
			const requiresEnabled = ![
				"hover",
				"scrollIntoViewIfNeeded",
				"focus",
				"blur"
			].includes(action);
			const element = await waitElement({
				execution,
				resolve,
				actionable: mutating && action !== "blur",
				editable: action === "fill" || action === "type",
				enabled: requiresEnabled,
				retargetControl,
				force: settings.force
			});
			const control = controlForElement(element);
			const actionElement = retargetControl ? control : element;
			if (prepared && (prepared.element !== element || prepared.actionElement !== actionElement || !element.isConnected || element.ownerDocument !== document)) throw new FirefoxDomError({ message: "The prepared frame action no longer identifies the same live element." });
			if (action === "textContent") return { value: element.textContent };
			if (action === "innerText") return { value: element.innerText ?? element.textContent ?? "" };
			if (action === "innerHTML") return { value: element.innerHTML };
			if (action === "getAttribute") return { value: element.getAttribute(stringArg({
				args,
				name: "Attribute name"
			})) };
			if (action === "inputValue") {
				if (![
					"input",
					"textarea",
					"select"
				].includes(control.localName)) throw new FirefoxDomError({ message: "inputValue requires an input, textarea, or select." });
				return { value: control.value };
			}
			if (action === "isEnabled") return { value: !isDisabled(control) };
			if (action === "isDisabled") return { value: isDisabled(control) };
			if (action === "isEditable") return { value: isEditable(control) };
			if (action === "isChecked") return { value: checkedState(control) };
			if (action === "boundingBox") {
				if (!isVisible(element)) return { value: null };
				const rect = element.getBoundingClientRect();
				return { value: {
					x: rect.x,
					y: rect.y,
					width: rect.width,
					height: rect.height
				} };
			}
			startAction({ execution });
			if (!["focus", "blur"].includes(action)) {
				actionElement.scrollIntoView({
					block: "center",
					inline: "center",
					behavior: "instant"
				});
				checkActive(execution);
				if (!settings.force && [
					"click",
					"dblclick",
					"check",
					"uncheck",
					"setChecked",
					"hover"
				].includes(action)) {
					let previous = actionElement.getBoundingClientRect();
					while (true) {
						await pause({
							execution,
							delay: 20
						});
						const current = actionElement.getBoundingClientRect();
						if (current.x === previous.x && current.y === previous.y && current.width === previous.width && current.height === previous.height) break;
						previous = current;
					}
				}
				assertActionable({
					element: actionElement,
					editable: action === "fill" || action === "type",
					enabled: requiresEnabled,
					receivesEvents: [
						"click",
						"dblclick",
						"check",
						"uncheck",
						"setChecked",
						"hover"
					].includes(action),
					force: settings.force
				});
			}
			const point = options.prepareOnly || prepared || [
				"click",
				"dblclick",
				"check",
				"uncheck",
				"setChecked",
				"hover"
			].includes(action) ? elementActionPoint(actionElement) : void 0;
			if (prepared && (!point || point.x !== prepared.point.x || point.y !== prepared.point.y)) throw new FirefoxDomError({ message: "The prepared Firefox frame action point moved before dispatch; take a fresh action preparation." });
			if (options.prepareOnly) {
				if (!point) throw new FirefoxDomError({ message: "The Firefox frame action has no visible input point." });
				const preparationId = randomId();
				for (const [id, record] of preparations) if (record.expiresAt <= Date.now()) preparations.delete(id);
				if (preparations.size >= 32) preparations.delete(preparations.keys().next().value);
				preparations.set(preparationId, {
					element,
					actionElement,
					requestId: execution.request.requestId,
					signature,
					point,
					expiresAt: Date.now() + 5e3
				});
				return { value: {
					point: {
						x: point.x,
						y: point.y
					},
					preparationId
				} };
			}
			if (settings.trial) return {
				text: "DOM actionability checks passed.",
				value: null
			};
			if (action === "click" || action === "dblclick") clickElement({
				element,
				double: action === "dblclick",
				point
			});
			else if (action === "fill") fillElement({
				element: control,
				value: stringArg({
					args,
					name: "Fill value"
				})
			});
			else if (action === "press") pressKey({
				element: control,
				key: stringArg({
					args,
					name: "Key"
				})
			});
			else if (action === "type") {
				focusElement(control);
				for (const key of stringArg({
					args,
					name: "Text"
				})) {
					checkActive(execution);
					pressKey({
						element: control,
						key
					});
					if (settings.delay) await pause({
						execution,
						delay: settings.delay
					});
				}
			} else if (action === "check" || action === "uncheck" || action === "setChecked") {
				if (action === "setChecked" && typeof args[0] !== "boolean") throw new FirefoxDomError({
					code: "invalid-request",
					message: "setChecked requires a boolean."
				});
				setChecked({
					element: control,
					checked: action === "setChecked" ? args[0] : action === "check",
					point
				});
			} else if (action === "selectOption") return { value: selectOptions({
				element: control,
				values: (args[0] === null ? [] : Array.isArray(args[0]) ? args[0] : [args[0]]).map((value) => {
					if (typeof value === "string") return value;
					if (value === null || typeof value !== "object" || Array.isArray(value) || !Object.keys(value).length || Object.keys(value).some((key) => {
						return ![
							"value",
							"label",
							"index"
						].includes(key);
					})) throw new FirefoxDomError({
						code: "invalid-request",
						message: "selectOption expects strings or objects with value, label, or index."
					});
					if (value.value !== void 0 && typeof value.value !== "string" || value.label !== void 0 && typeof value.label !== "string" || value.index !== void 0 && (typeof value.index !== "number" || !Number.isInteger(value.index) || value.index < 0)) throw new FirefoxDomError({
						code: "invalid-request",
						message: "Invalid selectOption descriptor."
					});
					return value;
				})
			}) };
			else if (action === "hover") hoverElement({
				element,
				point
			});
			else if (action === "focus") focusElement(control);
			else if (action === "blur") control.blur();
			else if (action !== "scrollIntoViewIfNeeded") throw new FirefoxDomError({
				code: "unsupported-capability",
				message: `Unknown Firefox DOM locator action ${String(action)}.`
			});
			return {
				text: `Completed ${action} using DOM input.`,
				value: null
			};
		};
		const execute = async (options) => {
			const { execution, evaluator } = options;
			const command = execution.request.command;
			if (command.method === "frame.check") {
				if (!options.frameIdForElement) throw new FirefoxDomError({
					code: "unsupported-capability",
					message: "Parent frame checks require the trusted Firefox extension world."
				});
				const frame = await waitElement({
					execution,
					resolve: () => {
						return resolveProgram(command.locator);
					}
				});
				if (!["iframe", "frame"].includes(frame.localName)) throw new FirefoxDomError({ message: "The frame selector does not refer to an iframe or frame element." });
				const frameId = options.frameIdForElement(frame);
				if (!Number.isInteger(frameId) || frameId <= 0) throw new FirefoxDomError({
					code: "resource-not-found",
					message: "The ancestor iframe no longer has a live Firefox frame identity."
				});
				const point = checkFramePoint({
					frame,
					point: command.point
				});
				return { value: {
					frameId,
					x: point.x,
					y: point.y
				} };
			}
			if (command.method === "frame.actionPoint") {
				if (!options.frameIdForElement) throw new FirefoxDomError({
					code: "unsupported-capability",
					message: "Frame action preparation requires the trusted Firefox extension world."
				});
				return performLocator({
					execution,
					locator: command.locator,
					action: command.action,
					args: command.args ?? [],
					prepareOnly: true
				});
			}
			if (command.method === "frame.resolve") {
				if (!options.frameIdForElement) throw new FirefoxDomError({
					code: "unsupported-capability",
					message: "Frame routing requires the trusted Firefox extension world; evaluate cannot resolve browser frame identities."
				});
				const frame = await waitElement({
					execution,
					resolve: () => {
						return resolveProgram(command.locator);
					}
				});
				if (!["iframe", "frame"].includes(frame.localName)) throw new FirefoxDomError({ message: "The frame selector does not refer to an iframe or frame element." });
				const frameId = options.frameIdForElement(frame);
				if (!Number.isInteger(frameId) || frameId <= 0) throw new FirefoxDomError({
					code: "resource-not-found",
					message: "Firefox could not resolve a live child frame for this element."
				});
				return { value: { frameId } };
			}
			if (command.method === "snapshot") return takeSnapshot(command);
			if (command.method === "screenshot.prepare") return prepareScreenshot(command);
			if (command.method === "screenshot.cleanup") {
				overlay?.remove();
				overlay = void 0;
				return { value: null };
			}
			if (command.method === "invalidate") {
				invalidate("explicit-invalidate");
				return { value: null };
			}
			if (command.method === "dispose") {
				disposed = true;
				invalidate("dispose");
				overlay?.remove();
				for (const observer of observers.values()) observer.disconnect();
				for (const cleanup of cleanups) cleanup();
				for (const [requestId, controller] of active) if (requestId !== execution.request.requestId) controller.abort();
				logs.length = 0;
				return { value: null };
			}
			if (command.method === "logs") {
				if (command.limit !== void 0 && (!Number.isInteger(command.limit) || command.limit < 1 || command.limit > 500)) throw new FirefoxDomError({
					code: "invalid-request",
					message: "logs limit must be between 1 and 500."
				});
				return {
					logs: logs.slice(-(command.limit ?? 100)),
					text: consoleAvailable ? "Console/error logs captured since this document was attached; earlier logs are unavailable." : "Error/rejection logs captured since attach. The Firefox page console bridge is unavailable in this document; page console output is incomplete."
				};
			}
			if (command.method === "page") {
				if (command.action === "title") return { value: document.title };
				if (command.action === "readyState") return { value: document.readyState };
				if (command.action === "url") return { value: document.URL };
				if (command.action === "content") {
					if (command.selector) return { value: strictElement(locate({ selector: command.selector })).outerHTML };
					return { value: `${document.doctype ? new view.XMLSerializer().serializeToString(document.doctype) : ""}${document.documentElement.outerHTML}` };
				}
				throw new FirefoxDomError({
					code: "invalid-request",
					message: "Unknown page read action."
				});
			}
			if (command.method === "evaluate") {
				if (!evaluator) throw new FirefoxDomError({
					code: "invalid-request",
					message: "The extension must supply a compiled evaluator; the DOM driver does not evaluate code strings."
				});
				const first = command.locator?.steps[0];
				if (first?.kind === "selector" && first.engine === "css" && (first.value.startsWith("@") || first.value.startsWith("aria-ref="))) throw new FirefoxDomError({
					code: "unsupported-capability",
					message: "Snapshot refs are bound to the trusted DOM world and cannot be passed to the separate evaluation world. Use a strict CSS or role locator for evaluate."
				});
				const element = command.locator ? await waitElement({
					execution,
					resolve: () => {
						return resolveProgram(command.locator);
					}
				}) : void 0;
				startAction({
					execution,
					reason: "evaluate"
				});
				try {
					return {
						value: browserJson(await evaluator(element)),
						text: "Evaluated in the Firefox isolated USER_SCRIPT world without extension APIs."
					};
				} finally {
					invalidate("evaluate");
				}
			}
			if (command.method === "locator") return performLocator({
				execution,
				locator: command.locator,
				action: command.action,
				args: command.args ?? [],
				expectedPoint: command.expectedPoint,
				preparationId: command.preparationId
			});
			if (command.method === "click" || command.method === "fill") {
				const selector = command.selector;
				return performLocator({
					execution,
					locator: locatorForSelector("html"),
					action: command.method,
					args: command.method === "fill" ? [command.value] : [],
					resolve: () => {
						return locate({
							selector,
							snapshotId: command.snapshotId
						});
					}
				});
			}
			if (command.method === "operation") throw new FirefoxDomError({
				code: "unsupported-capability",
				message: `${command.operation.kind} must be routed through the Firefox extension resource manager.`
			});
			throw new FirefoxDomError({
				code: "invalid-request",
				message: "Unknown Firefox DOM command."
			});
		};
		return {
			version: 1,
			get disposed() {
				return disposed;
			},
			cancel(requestId) {
				cancelled.add(requestId);
				if (cancelled.size > 500) cancelled.delete(cancelled.values().next().value);
				active.get(requestId)?.abort();
			},
			async run(request, evaluator, frameIdForElement) {
				const execution = {
					request,
					started: false,
					deadline: Date.now() + Math.min(5e3, request.timeoutMs && request.timeoutMs > 0 ? request.timeoutMs : 5e3),
					signal: new AbortController().signal
				};
				let registered = false;
				try {
					if (disposed) throw new FirefoxDomError({
						code: "resource-released",
						message: "This Firefox DOM driver was disposed; attach the tab before using it."
					});
					if (![
						request.requestId,
						request.sessionId,
						request.tabId,
						request.browserEpoch
					].every((id) => {
						return typeof id === "string" && id.length > 0 && id.length <= 512;
					})) throw new FirefoxDomError({
						code: "invalid-request",
						message: "A Firefox DOM request requires explicit request/session/tab/epoch identities."
					});
					if (binding && (binding.sessionId !== request.sessionId || binding.tabId !== request.tabId || binding.browserEpoch !== request.browserEpoch)) throw new FirefoxDomError({
						code: "ownership-mismatch",
						message: "This document is bound to another managed tab, session, or browser epoch."
					});
					if (cancelled.has(request.requestId)) throw new FirefoxDomError({
						code: "cancelled",
						message: "This request was cancelled before DOM execution."
					});
					if (active.has(request.requestId)) throw new FirefoxDomError({
						code: "invalid-request",
						message: "Duplicate Firefox DOM requestId is already active."
					});
					binding ??= {
						sessionId: request.sessionId,
						tabId: request.tabId,
						browserEpoch: request.browserEpoch
					};
					const controller = new AbortController();
					execution.signal = controller.signal;
					active.set(request.requestId, controller);
					registered = true;
					flushMutations();
					checkActive(execution);
					const data = await execute({
						execution,
						evaluator,
						frameIdForElement
					});
					checkActive(execution);
					if (data.value !== void 0) data.value = browserJson(data.value, jsonBudgetFor(request.command));
					return {
						requestId: request.requestId,
						ok: true,
						data: {
							...data,
							pageInfo: {
								tabId: request.tabId,
								url: document.URL,
								title: document.title
							}
						}
					};
				} catch (error) {
					return {
						requestId: request.requestId,
						ok: false,
						error: {
							code: error instanceof FirefoxDomError ? error.code : "execution-failed",
							message: error instanceof Error ? error.message : String(error),
							outcome: execution.started ? "unknown" : "not-started"
						}
					};
				} finally {
					if (registered) active.delete(request.requestId);
				}
			}
		};
	}
	if (typeof document !== "undefined" && (!globalThis.__piFirefoxDom || globalThis.__piFirefoxDom.disposed)) globalThis.__piFirefoxDom = createFirefoxDomDriver(document);
	//#endregion
	exports.MAX_CONTENT_JSON_CHARS = MAX_CONTENT_JSON_CHARS;
	exports.browserJson = browserJson;
	exports.createFirefoxDomDriver = createFirefoxDomDriver;
	return exports;
})({});
