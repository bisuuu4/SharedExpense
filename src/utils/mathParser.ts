/**
 * Safely evaluates arithmetic expressions without eval() or Function().
 * Supports numbers, +, -, *, /, and parentheses ().
 * Returns evaluated number or null if expression is invalid.
 */
export function evaluateMathExpression(expr: string): number | null {
  if (!expr || typeof expr !== 'string') return null;

  const trimmed = expr.trim();
  if (!trimmed) return null;

  // Check if expression contains invalid characters
  if (!/^[0-9+\-*/().\s]+$/.test(trimmed)) {
    return null;
  }

  // Reject invalid consecutive operators like ++, --, +*, *+, //, **, +/, /- etc.
  if (/[+\-*/]{2,}/.test(trimmed)) {
    return null;
  }

  // Tokenize
  const tokens: string[] = [];
  let i = 0;
  while (i < trimmed.length) {
    const char = trimmed[i];
    if (/\s/.test(char)) {
      i++;
      continue;
    }

    if (/[+\-*/()]/.test(char)) {
      // Check for unary minus / plus at start or after operator / open paren
      if (
        (char === '-' || char === '+') &&
        (tokens.length === 0 || ['+', '-', '*', '/', '('].includes(tokens[tokens.length - 1]))
      ) {
        let numStr = char;
        i++;
        while (i < trimmed.length && /[0-9.]/.test(trimmed[i])) {
          numStr += trimmed[i];
          i++;
        }
        if (numStr === '-' || numStr === '+') return null; // bare sign
        tokens.push(numStr);
        continue;
      }

      tokens.push(char);
      i++;
      continue;
    }

    if (/[0-9.]/.test(char)) {
      let numStr = '';
      while (i < trimmed.length && /[0-9.]/.test(trimmed[i])) {
        numStr += trimmed[i];
        i++;
      }
      // Check multiple decimal points
      if (numStr.split('.').length > 2) return null;
      tokens.push(numStr);
      continue;
    }

    return null; // Unknown character
  }

  if (tokens.length === 0) return null;

  // Parse using recursive descent / operator precedence
  let tokenIdx = 0;

  function parseExpression(): number | null {
    let left = parseTerm();
    if (left === null) return null;

    while (tokenIdx < tokens.length) {
      const op = tokens[tokenIdx];
      if (op === '+' || op === '-') {
        tokenIdx++;
        const right = parseTerm();
        if (right === null) return null;
        if (op === '+') left += right;
        else left -= right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parseFactor();
    if (left === null) return null;

    while (tokenIdx < tokens.length) {
      const op = tokens[tokenIdx];
      if (op === '*' || op === '/') {
        tokenIdx++;
        const right = parseFactor();
        if (right === null) return null;
        if (op === '*') {
          left *= right;
        } else {
          if (right === 0) return null; // Division by zero
          left /= right;
        }
      } else {
        break;
      }
    }
    return left;
  }

  function parseFactor(): number | null {
    if (tokenIdx >= tokens.length) return null;
    const token = tokens[tokenIdx];

    if (token === '(') {
      tokenIdx++;
      const val = parseExpression();
      if (val === null) return null;
      if (tokenIdx >= tokens.length || tokens[tokenIdx] !== ')') return null; // Mismatched paren
      tokenIdx++;
      return val;
    }

    const num = Number(token);
    if (isNaN(num)) return null;
    tokenIdx++;
    return num;
  }

  const result = parseExpression();
  if (result === null || tokenIdx !== tokens.length || !isFinite(result)) {
    return null;
  }

  return result;
}

/**
 * Checks if a string contains math operators (+, -, *, /).
 */
export function containsMathOperator(str: string): boolean {
  return /[+\-*/]/.test(str);
}
