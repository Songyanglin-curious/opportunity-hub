/**
 * 把仓库相对 glob 转换为路径正则。`**` 跨越零个或多个
 * 目录，`*` 限定在一个路径段内，`?` 匹配一个非斜杠字符；
 * 其他每个字符都按字面处理。不支持的括号、字符类和
 * extglob 语法会被显式拒绝，而不是静默匹配不到内容。
 * @param glob - 使用 `/` 分隔符的模式。
 * @returns 作用于正斜杠路径的锚定表达式。
 */
export function globToRegExp(glob: string): RegExp {
  if (/[[\]{}()!+@\\]/u.test(glob)) throw new Error(`unsupported glob syntax: ${glob}`)
  let expression = ''
  for (let index = 0; index < glob.length; index += 1) {
    const character = glob[index]
    if (character === '*') {
      if (glob[index + 1] === '*') {
        index += 1
        if (glob[index + 1] === '/') {
          index += 1
          expression += '(?:.*/)?'
        } else {
          expression += '.*'
        }
      } else {
        expression += '[^/]*'
      }
      continue
    }
    if (character === '?') {
      expression += '[^/]'
      continue
    }
    expression += (character ?? '').replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
  }
  return new RegExp(`^${expression}$`, 'u')
}
