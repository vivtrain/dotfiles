import type { Kind } from './palette'

export type Token = { kind: Kind; text: string }

type Lang = {
  keywords: string[]
  consts?: string[]
  builtins?: string[] // @variable.builtin: self, this
  builtinTypes?: string[]
  line?: string[] // line-comment openers
  block?: [string, string][]
  strings: string[] // delimiters, longest first
  stringPrefix?: RegExp // e.g. python f/r/b prefixes
  decorator?: RegExp // whole decorator token, anchored with y flag
  vars?: boolean // bash $VAR / ${...}
  keyColon?: boolean // `key:` / "key": → property (json/yaml)
  keyEquals?: boolean // `key =` at line start → property (toml)
  defWords?: string[] // next ident is a function name
  typeWords?: string[] // next ident is a type name
  caps?: boolean // Capitalized identifiers are types
}

const C_LIKE_STR = ['"', "'"]

const PY: Lang = {
  keywords: 'and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case type'.split(' '),
  consts: ['True', 'False', 'None', 'Ellipsis', 'NotImplemented'],
  builtins: ['self', 'cls'],
  builtinTypes: ['int', 'float', 'str', 'bool', 'list', 'dict', 'set', 'tuple', 'bytes', 'object', 'type'],
  line: ['#'],
  strings: ['"""', "'''", '"', "'"],
  stringPrefix: /[rRbBfFuU]{1,2}(?=['"])/y,
  decorator: /@[A-Za-z_][\w.]*/y,
  defWords: ['def'],
  typeWords: ['class'],
  caps: true,
}

const JS: Lang = {
  keywords: 'abstract as async await break case catch class const continue debugger declare default delete do else enum export extends finally for from function get if implements import in instanceof interface keyof let namespace new of private protected public readonly return satisfies set static switch throw try type typeof var void while with yield'.split(' '),
  consts: ['true', 'false', 'null', 'undefined', 'NaN', 'Infinity'],
  builtins: ['this', 'super'],
  builtinTypes: ['string', 'number', 'boolean', 'any', 'unknown', 'never', 'void', 'object', 'bigint', 'symbol'],
  line: ['//'],
  block: [['/*', '*/']],
  strings: ['`', '"', "'"],
  decorator: /@[A-Za-z_][\w.]*/y,
  defWords: ['function'],
  typeWords: ['class', 'interface', 'type', 'enum', 'extends', 'implements', 'new'],
  caps: true,
}

const C: Lang = {
  keywords: 'auto break case catch class const constexpr continue default delete do else enum explicit extern for friend goto if inline mutable namespace new noexcept operator override private protected public register return sizeof static static_cast dynamic_cast reinterpret_cast const_cast struct switch template this throw try typedef typename union using virtual volatile while final co_await co_return co_yield concept requires'.split(' '),
  consts: ['true', 'false', 'nullptr', 'NULL'],
  builtins: ['this', 'std'],
  line: ['//'],
  block: [['/*', '*/']],
  strings: C_LIKE_STR,
  decorator: /#\s*[a-z]+/y,
  typeWords: ['class', 'struct', 'enum', 'union', 'typename'],
  caps: true,
}
const C_TYPES = 'void bool char short int long float double unsigned signed size_t uint8_t uint16_t uint32_t uint64_t int8_t int16_t int32_t int64_t'.split(' ')

const RUST: Lang = {
  keywords: 'as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return static struct trait type unsafe use where while'.split(' '),
  consts: ['true', 'false', 'None', 'Some', 'Ok', 'Err'],
  builtins: ['self', 'Self', 'super'],
  builtinTypes: ['i8', 'i16', 'i32', 'i64', 'i128', 'isize', 'u8', 'u16', 'u32', 'u64', 'u128', 'usize', 'f32', 'f64', 'bool', 'char', 'str'],
  line: ['//'],
  block: [['/*', '*/']],
  strings: ['"'],
  decorator: /#!?\[[^\]\n]*\]|[a-z_][\w]*!/y,
  defWords: ['fn'],
  typeWords: ['struct', 'enum', 'trait', 'impl', 'type'],
  caps: true,
}

const GO: Lang = {
  keywords: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var'.split(' '),
  consts: ['true', 'false', 'nil', 'iota'],
  builtinTypes: ['int', 'int8', 'int16', 'int32', 'int64', 'uint', 'uint8', 'uint16', 'uint32', 'uint64', 'float32', 'float64', 'string', 'bool', 'byte', 'rune', 'error', 'any'],
  line: ['//'],
  block: [['/*', '*/']],
  strings: ['`', '"', "'"],
  defWords: ['func'],
  typeWords: ['type'],
  caps: false,
}

const JAVA: Lang = { ...JS, keywords: 'abstract assert break case catch class continue default do else enum extends final finally for if implements import instanceof interface native new package private protected public return static super switch synchronized throw throws transient try var void volatile while record sealed permits yield'.split(' '), consts: ['true', 'false', 'null'], builtins: ['this', 'super'], builtinTypes: ['int', 'long', 'double', 'float', 'boolean', 'char', 'byte', 'short', 'void', 'String'], strings: ['"""', '"', "'"], defWords: [] }

const LUA: Lang = {
  keywords: 'and break do else elseif end for function goto if in local not or repeat return then until while'.split(' '),
  consts: ['true', 'false', 'nil'],
  builtins: ['self'],
  line: ['--'],
  block: [['--[[', ']]']],
  strings: ['[[', '"', "'"],
  defWords: ['function'],
}

const SH: Lang = {
  keywords: 'if then else elif fi for while until do done case esac in function select return exit local export readonly declare set unset shift source alias break continue trap eval exec'.split(' '),
  consts: ['true', 'false'],
  line: ['#'],
  strings: ['"', "'"],
  vars: true,
}

const JSON_: Lang = { keywords: [], consts: ['true', 'false', 'null'], strings: ['"'], keyColon: true, line: ['//'] }
const YAML: Lang = { keywords: [], consts: ['true', 'false', 'null', 'yes', 'no', 'on', 'off', '~'], line: ['#'], strings: ['"', "'"], keyColon: true }
const TOML: Lang = { keywords: [], consts: ['true', 'false'], line: ['#'], strings: ['"""', "'''", '"', "'"], keyEquals: true }

const LANGS: Record<string, Lang> = {}
const alias = (lang: Lang, ...names: string[]) => names.forEach(n => (LANGS[n] = lang))
alias(PY, 'python', 'py', 'python3')
alias(JS, 'javascript', 'js', 'jsx', 'mjs', 'cjs', 'typescript', 'ts', 'tsx')
alias({ ...C, builtinTypes: C_TYPES }, 'c', 'cpp', 'c++', 'cc', 'cxx', 'h', 'hpp', 'cuda', 'cu', 'arduino', 'ino')
alias(RUST, 'rust', 'rs')
alias(GO, 'go', 'golang')
alias(JAVA, 'java', 'kotlin', 'kt', 'csharp', 'cs', 'c#')
alias(LUA, 'lua')
alias(SH, 'bash', 'sh', 'shell', 'zsh', 'console')
alias(JSON_, 'json', 'jsonc', 'json5')
alias(YAML, 'yaml', 'yml')
alias(TOML, 'toml', 'ini', 'conf')

export const supports = (language: string) => language in LANGS

// nvim splits these off @keyword: @keyword.repeat (yellow) and @keyword.import (blue).
const REPEAT = new Set(['for', 'while', 'loop', 'do', 'done', 'until', 'repeat'])
const IMPORT = new Set(['import', 'from', 'use', 'package', 'require', 'source'])

const NUMBER = /(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*(?:\.\d[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d+)?)[a-zA-Z]*/y
const IDENT = /[A-Za-z_][\w]*/y
const SPACE = /[ \t]+/y
const OPS = /[+\-*/%=<>!&|^~?:]+/y
const SH_VAR = /\$(?:\{[^}\n]*\}|[A-Za-z_]\w*|[0-9@#?*$!-])/y

function match(re: RegExp, src: string, i: number): string | null {
  re.lastIndex = i
  const m = re.exec(src)
  return m ? m[0] : null
}

// Scan a string from `i` (at its opener `open`), honoring backslash escapes.
function scanString(src: string, i: number, open: string, raw: boolean): number {
  const close = open === '[[' ? ']]' : open
  const multiline = open.length > 1 || open === '`'
  let j = i + open.length
  while (j < src.length) {
    if (!raw && src[j] === '\\') { j += 2; continue }
    if (src.startsWith(close, j)) return j + close.length
    if (src[j] === '\n' && !multiline) return j
    j++
  }
  return src.length
}

function nextNonSpace(src: string, i: number): string {
  while (i < src.length && (src[i] === ' ' || src[i] === '\t')) i++
  return src[i] ?? ''
}

export function tokenize(src: string, language: string): Token[] {
  const L = LANGS[language]
  if (!L) return [{ kind: 'text', text: src }]
  const out: Token[] = []
  const kw = new Set(L.keywords), consts = new Set(L.consts ?? []), builtins = new Set(L.builtins ?? [])
  const builtinTypes = new Set(L.builtinTypes ?? [])
  const defWords = new Set(L.defWords ?? []), typeWords = new Set(L.typeWords ?? [])
  let prevWord = '' // last identifier, for def/class lookahead
  let prevSig = '' // last significant char, for `.prop`
  let lineStart = true
  const push = (kind: Kind, text: string) => {
    const last = out[out.length - 1]
    if (last && last.kind === kind) last.text += text
    else out.push({ kind, text })
  }

  let i = 0
  while (i < src.length) {
    const ch = src[i] ?? ''
    if (ch === '\n') { push('text', '\n'); i++; lineStart = true; continue }
    const sp = match(SPACE, src, i)
    if (sp) { push('text', sp); i += sp.length; continue }
    const atLineStart = lineStart
    lineStart = false

    // Block comments (before line comments: lua's --[[ starts with --).
    const blk = L.block?.find(([o]) => src.startsWith(o, i))
    if (blk) {
      const end = src.indexOf(blk[1], i + blk[0].length)
      const j = end < 0 ? src.length : end + blk[1].length
      push('comment', src.slice(i, j)); i = j; continue
    }
    // Line comments. In shell, # only starts one at a word boundary.
    const lc = L.line?.find(o => src.startsWith(o, i))
    if (lc && !(L.vars && i > 0 && !/\s/.test(src[i - 1] ?? ''))) {
      const end = src.indexOf('\n', i)
      const j = end < 0 ? src.length : end
      push('comment', src.slice(i, j)); i = j; continue
    }
    // Decorators, attributes, preprocessor lines, macros.
    if (L.decorator) {
      const d = match(L.decorator, src, i)
      if (d && (d[0] !== '#' || atLineStart || d.startsWith('#['))) { push('decorator', d); i += d.length; prevSig = 'x'; continue }
    }
    // Strings, with an optional prefix (python f"", r'').
    const pre = L.stringPrefix ? match(L.stringPrefix, src, i) ?? '' : ''
    const open = L.strings.find(s => src.startsWith(s, i + pre.length))
    if (open) {
      const raw = /[rR]/.test(pre) || (L.vars === true && open === "'")
      const j = scanString(src, i + pre.length, open, raw)
      const text = src.slice(i, j)
      const isKey = (L.keyColon && nextNonSpace(src, j) === ':') || (L.keyEquals && atLineStart && nextNonSpace(src, j) === '=')
      push(isKey ? 'property' : 'string', text); i = j; prevSig = '"'; continue
    }
    if (L.vars) {
      const v = match(SH_VAR, src, i)
      if (v) { push('builtin', v); i += v.length; prevSig = 'x'; continue }
    }
    // Shell flags: -f, --force-with-lease.
    if (L.vars && ch === '-' && /\s/.test(src[i - 1] ?? ' ')) {
      const flag = match(/--?[\w-]+(=?)/y, src, i)
      if (flag) { push('operator', flag); i += flag.length; prevSig = 'x'; continue }
    }
    const num = /[\d.]/.test(ch) ? match(NUMBER, src, i) : null
    if (num && num !== '.') {
      // Not the tail of an identifier like x1.
      push('number', num); i += num.length; prevSig = '0'; continue
    }
    const id = match(IDENT, src, i)
    if (id) {
      // Shell words carry dashes: --flag, foo-bar.
      let word = id
      if (L.vars) word = match(/[A-Za-z_][\w-]*/y, src, i) ?? id
      const after = nextNonSpace(src, i + word.length)
      let kind: Kind = 'text'
      if ((L.keyColon && after === ':' && (atLineStart || prevSig === '{' || prevSig === ',')) || (L.keyEquals && atLineStart && after === '=')) kind = 'property'
      else if (L.vars && atLineStart && !kw.has(word)) kind = 'func' // shell: command position
      else if (kw.has(word)) kind = REPEAT.has(word) ? 'repeat' : IMPORT.has(word) ? 'import' : 'keyword'
      else if (consts.has(word)) kind = 'number'
      else if (defWords.has(prevWord)) kind = 'func'
      else if (typeWords.has(prevWord)) kind = 'type'
      else if (builtins.has(word)) kind = 'builtin'
      else if (builtinTypes.has(word)) kind = 'type'
      else if (after === '(') kind = 'func'
      else if (prevSig === '.') kind = 'property'
      else if (L.caps && /^[A-Z]/.test(word) && /[a-z]/.test(word)) kind = 'type'
      push(kind, word); i += word.length; prevWord = word; prevSig = 'a'
      if (L.vars && /^(then|do|else|elif|sudo|exec)$/.test(word)) lineStart = true
      continue
    }
    const op = match(OPS, src, i)
    if (op) {
      push('operator', op); i += op.length; prevSig = op.slice(-1); prevWord = ''
      if (L.vars && /^(\|\|?|&&)$/.test(op)) lineStart = true
      continue
    }
    push('punct', ch); i++; prevSig = ch
    if (ch !== '(' && ch !== ',') prevWord = ''
    // After a pipe or ; in shell, the next word is a command.
    if (L.vars && (ch === ';' || ch === '(')) lineStart = true
  }
  return out
}

// Split tokens into lines of spans.
export function toLines(tokens: Token[]): Token[][] {
  let cur: Token[] = []
  const lines: Token[][] = [cur]
  for (const t of tokens) {
    t.text.split('\n').forEach((p, k) => {
      if (k > 0) lines.push((cur = []))
      if (p) cur.push({ kind: t.kind, text: p.replace(/\t/g, '    ') })
    })
  }
  return lines
}
