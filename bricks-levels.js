// Уровни «Кирпичей»: 10 клеток в ширину. a, c–f обычный кирпич, s два удара, S три удара, b взрывной, # камень, . пусто.
// speed — скорость мяча, клеток в секунду. Каждый уровень проходит автоигрок (e2e/test_bricks.py).
const BRLEVELS={SETS:{
1:[
 {name:'Первый ряд',speed:7.6,rows:['..........','..........','aaaaaaaaaa','cccccccccc','eeeeeeeeee']},
 {name:'Шахматы',speed:7.7,rows:['..........','a.a.a.a.a.','.c.c.c.c.c','a.a.a.a.a.','.c.c.c.c.c','a.a.a.a.a.','.c.c.c.c.c']},
 {name:'Пирамида',speed:7.8,rows:['..........','....aa....','...cccc...','..eeeeee..','.dddddddd.','ffffffffff']},
 {name:'Окна',speed:7.9,rows:['..........','aaaaaaaaaa','a..aaaa..a','a..aaaa..a','cccccccccc','c..cccc..c','c..cccc..c','cccccccccc']},
 {name:'Хлопушка',speed:8.1,rows:['..........','eeeeeeeeee','eebeeeebee','eeeeeeeeee','..........','aaaaaaaaaa','aaaabbaaaa','aaaaaaaaaa']},
 {name:'Сердце',speed:8.2,rows:['..........','..dd..dd..','.dddddddd.','dddddddddd','dddddddddd','.dddddddd.','..dddddd..','...dddd...','....dd....']},
 {name:'Крепкий ряд',speed:8.3,rows:['..........','cccccccccc','eeeeeeeeee','cccccccccc','..........','ssssssssss']},
 {name:'Два столба',speed:8.4,rows:['..........','.aaaaaaaa.','.a......a.','.a.eeee.a.','.a.ebbe.a.','.a.eeee.a.','.a......a.','.aaaaaaaa.','#........#']},
 {name:'Волны',speed:8.5,rows:['..........','cc..cc..cc','.cc..cc..c','..ff..ff..','f..ff..ff.','aa..aa..aa','.aa..aa..a','..ss..ss..','s..ss..ss.']},
 {name:'Ворота',speed:8.7,rows:['..........','eeeeeeeeee','eebeeeebee','ssssssssss','..........','###....###','..........','aaaaaaaaaa','cccccccccc']}
],
2:[
 {name:'Дозорная',speed:8.5,rows:['a........a','aa......aa','.a.ssss.a.','.a.sees.a.','.a.ssss.a.','.acccccca.','.accbbcca.','.acccccca.']},
 {name:'Бойницы',speed:8.7,rows:['..........','ffffffffff','f#ff##ff#f','ffffffffff','..........','eeeeeeeeee','e#ee##ee#e','eeeeeeeeee']},
 {name:'Мост',speed:8.8,rows:['..........','aaaaaaaaaa','ssssssssss','..........','cc......cc','ccc....ccc','cccc..cccc','##......##']},
 {name:'Лестница',speed:8.8,rows:['a.........','aa........','aac.......','aacc......','aacce.....','aaccee....','aacceed...','aacceedd..','aacceeddf.','sssssssss.']},
 {name:'Замок',speed:8.9,rows:['..........','s.s.ss.s.s','ssssssssss','aaaaaaaaaa','aaabaabaaa','aaaa..aaaa','aaaa..aaaa','aaaa..aaaa']},
 {name:'Колодец',speed:8.9,rows:['..........','cccccccccc','#cccccccc#','#eeeeeeee#','#eebeebee#','#ffffffff#','#ffffffff#','#........#','#........#']},
 {name:'Порох',speed:9,rows:['..........','sbssssssbs','ssssssssss','..........','dddbddbddd','dddddddddd','..........','aabaaaabaa']},
 {name:'Этажи',speed:9,rows:['..........','aaaaaaaaaa','.##.##.##.','cccccccccc','##..##..##','eeeeeeeeee','.##.##.##.','ffffffffff']},
 {name:'Часы',speed:9.2,rows:['..........','ssssssssss','.cccccccc.','..cccccc..','...cbbc...','....cc....','...eeee...','..eeeeee..','.eeeeeeee.','ssssssssss']},
 {name:'Цитадель',speed:9.3,rows:['..........','SSSSSSSSSS','S........S','S.eeeeee.S','S.ebeebe.S','S.eeeeee.S','S........S','SSSS..SSSS','#........#']}
],
4:[
 {name:'Решето',speed:9.3,rows:['..........','s#s#s#s#s#','..........','#s#s#s#s#s','..........','s#s#s#s#s#','..........','aaaaaaaaaa','cccccccccc']},
 {name:'Глаз',speed:9.4,rows:['..........','...ssss...','.sseeeess.','sseeSSeess','seeSbbSees','sseeSSeess','.sseeeess.','...ssss...']},
 {name:'Тоннели',speed:9.5,rows:['..........','a#c#ee#d#f','a#c#ee#d#f','a#c#ee#d#f','a#c#ee#d#f','a#c#ee#d#f','a#c#ee#d#f','a.c.ee.d.f','sssss.ssss']},
 {name:'Змея',speed:9.5,rows:['..........','ssssssssss','.........s','ssssssssss','s.........','ssssssssss','.........s','ssssssssss','s.........','aaaaaaaaaa']},
 {name:'Склад пороха',speed:9.6,rows:['..........','SSSSSSSSSS','SbSSSSSSbS','SSSSSSSSSS','..........','##......##','..........','ssbssssbss','ssssssssss']},
 {name:'Крест',speed:9.8,rows:['....SS....','....SS....','....SS....','aaaaSSaaaa','SSSSbbSSSS','aaaaSSaaaa','....SS....','....SS....','#...SS...#','....SS....']},
 {name:'Паутина',speed:9.8,rows:['..........','s...ss...s','.s..ss..s.','..s.ss.s..','...ssss...','ssssbbssss','...ssss...','..s.ss.s..','.s..ss..s.','s...ss...s']},
 {name:'Щиты',speed:9.9,rows:['..........','dddddddddd','dbddddddbd','dddddddddd','ssssssssss','..........','##..##..##','..........','eeeeeeeeee','..##..##..']},
 {name:'Сейф',speed:10,rows:['..........','##########','#SSbSSbSS#','#SSSSSSSS#','#eeeeeeee#','#eeeeeeee#','###....###','..........','aaaaaaaaaa','ssssssssss']},
 {name:'Выпускной',speed:10.1,rows:['SSSSSSSSSS','SbSSbbSSbS','ssssssssss','#.######.#','eeeeeeeeee','eebeeeebee','ssssssssss','..........','#..#..#..#','..........','aaaaaaaaaa','cccccccccc']}
]}};
