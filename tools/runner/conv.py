# Записывает уровни из json (вывод build.py) в runner-levels.js как набор 1 «Разминка».
# Внимание: заменяет весь SETS целиком — для второго набора скрипт нужно дописать.
# Запуск: python3 conv.py lv.json
import json,sys,os
F=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','runner-levels.js')
lv=json.load(open(sys.argv[1]))
src=open(F).read()
head=src[:src.index('const SETS={')]
tail=src[src.index('};\n',src.index('const SETS={'))+3:]
body='const SETS={\n  1:[ // Разминка\n'+',\n'.join('    {name:%s,rows:[\n%s]}'%(json.dumps(l['name'],ensure_ascii=False),',\n'.join('      '+json.dumps(r) for r in l['rows'])) for l in lv)+'\n  ]\n};\n'
open(F,'w').write(head+body+tail)
