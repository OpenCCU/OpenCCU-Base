(function() {
	// The bundled Rhino 1.7R1 has no JSON.parse. Read only flat JSON objects
	// with scalar values, which can be rendered as documentation tags.
	function parseTags(src) {
		var tokens = /([ \t\r\n]+)|("(?:[^"\\\x00-\x1f]|\\(?:["\\\/bfnrt]|u[0-9a-fA-F]{4}))*"|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?|true|false|null|[{}:,])|[\s\S]/g;
		// Rhino can reuse the regexp literal between calls.
		tokens.lastIndex = 0;
		var pos = 0;
		var escapes = {"b": "\b", "f": "\f", "n": "\n", "r": "\r", "t": "\t"};

		function next() {
			var match = tokens.exec(src);
			if (match && match[1]) match = tokens.exec(src);
			if (!match) return "";
			pos = tokens.lastIndex;
			return match[2] || "";
		}

		function decodeString(token) {
			return token.slice(1, -1).replace(/\\(u[0-9a-fA-F]{4}|.)/g, function(match, escape) {
				if (escape.charAt(0) == "u") return String.fromCharCode(parseInt(escape.slice(1), 16));
				return escapes[escape] || escape;
			});
		}

		var tags = {};
		var tagged = "";
		if (next() != "{") return null;
		var key = next();
		if (key != "}") {
			do {
				if (key.charAt(0) != '"') return null;
				var name = decodeString(key);
				if (!name || /\s/.test(name) || next() != ":") return null;

				var value = next();
				if (value.charAt(0) == '"') value = decodeString(value);
				else if (/^[-0-9]/.test(value)) value = String(Number(value));
				else if (value != "true" && value != "false" && value != "null") return null;

				// Prefix keys so they cannot collide with object properties.
				tags["@"+name] = value;
				var delimiter = next();
				if (delimiter == "}") break;
				if (delimiter != ",") return null;
				key = next();
			} while (true);
		}
		if (/[^ \t\r\n]/.test(src.slice(pos))) return null;

		for (var tag in tags) {
			if (Object.prototype.hasOwnProperty.call(tags, tag)) tagged += tag+" "+tags[tag]+"\n";
		}
		return tagged;
	}

	JSDOC.PluginManager.registerPlugin(
		"JSDOC.commentSrcJson",
		{
			onDocCommentSrc: function(comment) {
				var marker = /^\s*@json\b/;
				if (!marker.test(comment.src)) return;

				var tagged = parseTags(comment.src.replace(marker, ""));
				if (tagged === null) {
					LOG.warn("Ignoring invalid @json documentation comment: expected a JSON object with scalar tag values.");
					comment.src = "";
					return;
				}
				comment.src = tagged;
			}
		}
	);
})();
