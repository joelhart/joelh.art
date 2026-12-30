const fs = require('fs');
let file = 'deepworks-src/src/ui/InventoryPanel.ts';
let code = fs.readFileSync(file, 'utf8');

// Remove const append helper if present
code = code.replace(/const append =[\s\S]*?};\n*/g, '');

function replaceAppends(text) {
  let result = '';
  let i = 0;
  while (i < text.length) {
    let idx = text.indexOf('.append(', i);
    if (idx === -1) {
      result += text.slice(i);
      break;
    }
    let chunk = text.slice(0, idx);
    let lastNewline = chunk.lastIndexOf('\n');
    let lineStart = lastNewline === -1 ? 0 : lastNewline + 1;
    let prefix = chunk.slice(lineStart);
    let targetMatch = prefix.match(/([a-zA-Z0-9_$]+(\.[a-zA-Z0-9_$]+)*|\([^)]+\)|\[[^\]]+\])$/);
    if (!targetMatch) {
      result += text.slice(i, idx + 8);
      i = idx + 8;
      continue;
    }
    let target = targetMatch[0];
    let actualIdx = idx - target.length;
    result += text.slice(i, actualIdx);

    let parenDepth = 0;
    let startParen = idx + 7;
    let endParen = -1;
    for (let p = startParen; p < text.length; p++) {
      if (text[p] === '(') parenDepth++;
      else if (text[p] === ')') {
        if (parenDepth === 0) {
          endParen = p;
          break;
        }
        parenDepth--;
      }
    }
    if (endParen === -1) {
      result += text.slice(actualIdx);
      break;
    }

    let argsStr = text.slice(startParen + 1, endParen);
    let args = [];
    let currentArg = '';
    let depth = 0;
    for (let c = 0; c < argsStr.length; c++) {
      let char = argsStr[c];
      if (char === '(' || char === '[' || char === '{') depth++;
      else if (char === ')' || char === ']' || char === '}') depth--;
      if (char === ',' && depth === 0) {
        args.push(currentArg.trim());
        currentArg = '';
      } else {
        currentArg += char;
      }
    }
    if (currentArg.trim()) args.push(currentArg.trim());

    let replacement = args.map(arg => `${target}.appendChild(${arg});`).join('\n');
    result += replacement;
    i = endParen + 1;
  }
  return result;
}

code = replaceAppends(code);
fs.writeFileSync(file, code);
console.log('Successfully transformed append calls in InventoryPanel.ts');
