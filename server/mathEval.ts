/**
 * Safe recursive-descent arithmetic evaluator (no eval / new Function).
 * Supports +, -, *, /, %, ^, parentheses, unary +/-, and common math helpers.
 */
export function evaluateMathExpression(raw: string): number {
  const input = raw.replace(/\s+/g, "").toLowerCase();
  if (!input || input.length > 200) {
    throw new Error("تعبير حسابي غير صالح أو طويل جداً.");
  }

  let pos = 0;

  const peek = () => input[pos] ?? "";
  const consume = () => input[pos++] ?? "";

  function parseExpression(): number {
    let value = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = consume();
      const right = parseTerm();
      value = op === "+" ? value + right : value - right;
    }
    return value;
  }

  function parseTerm(): number {
    let value = parsePower();
    while (peek() === "*" || peek() === "/" || peek() === "%") {
      const op = consume();
      const right = parsePower();
      if (op === "*") value *= right;
      else if (op === "/") {
        if (right === 0) throw new Error("لا يمكن القسمة على صفر.");
        value /= right;
      } else {
        if (right === 0) throw new Error("لا يمكن حساب باقي القسمة على صفر.");
        value %= right;
      }
    }
    return value;
  }

  function parsePower(): number {
    let base = parseUnary();
    if (peek() === "^") {
      consume();
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === "+") {
      consume();
      return parseUnary();
    }
    if (peek() === "-") {
      consume();
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    if (peek() === "(") {
      consume();
      const value = parseExpression();
      if (consume() !== ")") throw new Error("أقواس غير متوازنة في التعبير.");
      return value;
    }

    if (/[a-z]/.test(peek())) {
      let name = "";
      while (/[a-z]/.test(peek())) name += consume();
      if (name === "pi") return Math.PI;
      if (name === "e") return Math.E;
      if (consume() !== "(") throw new Error(`دالة غير متوقعة: ${name}`);
      const arg = parseExpression();
      if (consume() !== ")") throw new Error(`قوس إغلاق مفقود للدالة: ${name}`);
      switch (name) {
        case "sqrt":
          if (arg < 0) throw new Error("جذر عدد سالب غير مدعوم.");
          return Math.sqrt(arg);
        case "abs":
          return Math.abs(arg);
        case "round":
          return Math.round(arg);
        case "floor":
          return Math.floor(arg);
        case "ceil":
          return Math.ceil(arg);
        case "log":
          return Math.log10(arg);
        case "ln":
          return Math.log(arg);
        case "sin":
          return Math.sin(arg);
        case "cos":
          return Math.cos(arg);
        case "tan":
          return Math.tan(arg);
        default:
          throw new Error(`دالة غير مدعومة: ${name}`);
      }
    }

    let numStr = "";
    while (/[0-9.]/.test(peek())) numStr += consume();
    if (!numStr) {
      throw new Error(`رمز غير متوقع عند الموضع ${pos}`);
    }
    const parsed = Number(numStr);
    if (!Number.isFinite(parsed)) {
      throw new Error(`رقم غير صالح: ${numStr}`);
    }
    return parsed;
  }

  const result = parseExpression();
  if (pos !== input.length) {
    throw new Error(`رموز إضافية غير متوقعة في التعبير: ${input.slice(pos)}`);
  }
  if (!Number.isFinite(result)) {
    throw new Error("نتيجة الحساب خارج النطاق العددي.");
  }
  return Math.round(result * 1e10) / 1e10;
}
