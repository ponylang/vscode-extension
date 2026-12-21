## Fix syntax highlighting for Pony declarations and literals

VS Code now highlights annotated declarations and bare methods such as `fun @callback()`. Previously, adding an annotation could change the highlighting of the entire declaration. An apostrophe in a name such as `is'` could also cause VS Code to highlight several lines of code as a character literal.

VS Code now highlights `iftype`, `addressof`, `__loc`, generic capabilities such as `#send`, and Pony operators. It also highlights triple-quoted strings, numbers that start with `0X` or `0B`, and the `\e` escape.

