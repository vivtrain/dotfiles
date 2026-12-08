// Your NvChad colors: base46 catppuccin (treesitter.lua / syntax.lua mappings plus the
// theme's polish_hl) with the chadrc overrides, so code reads as it does in nvim.
export const PALETTE = {
  text: '#c7d1ff', // @variable: lavender (catppuccin polish_hl)
  keyword: '#cba6f7', // @keyword: base0E
  repeat: '#fae3b0', // @keyword.repeat (for/while): base0A
  import: '#89b4fa', // @keyword.import -> Include: base0D
  func: '#89b4fa', // @function, @function.builtin: base0D
  type: '#fae3b0', // @type, @type.builtin: base0A
  string: '#abe9b3', // @string: base0B
  number: '#f8bd96', // @number, @constant, @boolean: base09
  comment: '#808090', // Comment: chadrc light_grey
  builtin: '#f38ba8', // @variable.builtin (self/this): catppuccin polish_hl red
  decorator: '#fae3b0', // @attribute, PreProc: base0A
  property: '#b5e8e0', // @property: teal (catppuccin polish_hl)
  operator: '#bfc6d4', // @operator: base05
  punct: '#f38ba8', // @punctuation.bracket/delimiter: base0F
} as const

export type Kind = keyof typeof PALETTE
