import re
import pathlib

root = pathlib.Path('src')
changed = []

# 把 from './x' 或 from '../y' 里的相对模块说明符补上 .ts 扩展名，
# 这样 Node 24 的原生 TS 支持可以直接执行这些文件（无需打包器）。
pattern = re.compile(r"""(from\s+['"])(\.\.?/[^'"]*?)(['"])""")


def fix(m):
    head, name, tail = m.group(1), m.group(2), m.group(3)
    if name.endswith('.ts') or name.endswith('.js'):
        return m.group(0)
    return f'{head}{name}.ts{tail}'


for p in root.rglob('*.ts'):
    s = p.read_text(encoding='utf-8')
    s2 = pattern.sub(fix, s)
    if s2 != s:
        p.write_text(s2, encoding='utf-8')
        changed.append(str(p))

print('changed:', len(changed))
for c in changed:
    print('  ', c)
