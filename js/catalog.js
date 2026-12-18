/* Каталог элементов конструктора.
   furniture — параметрическая коробка (можно красить/текстурировать, тянуть размеры).
   symbol    — метка на плане (розетка, щиток, вода и т.д.), в 3D маленький маркер.
   Размеры в сантиметрах: w — ширина (X), d — глубина (Y), h — высота (Z/вверх). */
window.CATALOG = {
  "Мебель": [
    {id:"bed2",    name:"Кровать 2-сп", ico:"🛏", kind:"furniture", w:160, d:200, h:50, color:"#8d6e63"},
    {id:"bed1",    name:"Кровать 1-сп", ico:"🛏", kind:"furniture", w:90,  d:200, h:50, color:"#8d6e63"},
    {id:"sofa",    name:"Диван",        ico:"🛋", kind:"furniture", w:200, d:90,  h:85, color:"#5c6bc0"},
    {id:"armchair",name:"Кресло",       ico:"🪑", kind:"furniture", w:75,  d:80,  h:85, color:"#5c6bc0"},
    {id:"table",   name:"Стол",         ico:"🍽", kind:"furniture", w:120, d:80,  h:75, color:"#a1887f"},
    {id:"chair",   name:"Стул",         ico:"🪑", kind:"furniture", w:45,  d:45,  h:90, color:"#a1887f"},
    {id:"wardrobe",name:"Шкаф",         ico:"🚪", kind:"furniture", w:120, d:60,  h:230,color:"#b0bec5"},
    {id:"tv",      name:"ТВ-тумба",     ico:"📺", kind:"furniture", w:160, d:45,  h:50, color:"#455a64"},
    {id:"desk",    name:"Рабочий стол", ico:"💻", kind:"furniture", w:140, d:70,  h:75, color:"#a1887f"}
  ],
  "Кухня": [
    {id:"kitchen", name:"Кух. модуль",  ico:"🧱", kind:"furniture", w:60,  d:60,  h:85, color:"#cfd8dc"},
    {id:"fridge",  name:"Холодильник",  ico:"🧊", kind:"furniture", w:60,  d:65,  h:190,color:"#eceff1"},
    {id:"stove",   name:"Плита",        ico:"🔥", kind:"furniture", w:60,  d:60,  h:85, color:"#90a4ae"},
    {id:"sinkk",   name:"Мойка",        ico:"🚰", kind:"furniture", w:80,  d:60,  h:85, color:"#b0bec5"},
    {id:"island",  name:"Остров",       ico:"🧱", kind:"furniture", w:120, d:90,  h:90, color:"#cfd8dc"}
  ],
  "Сантехника": [
    {id:"toilet",  name:"Унитаз",       ico:"🚽", kind:"furniture", w:40,  d:65,  h:80, color:"#eceff1"},
    {id:"sink",    name:"Раковина",     ico:"🧼", kind:"furniture", w:55,  d:45,  h:85, color:"#eceff1"},
    {id:"bath",    name:"Ванна",        ico:"🛁", kind:"furniture", w:170, d:75,  h:60, color:"#eceff1"},
    {id:"shower",  name:"Душ",          ico:"🚿", kind:"furniture", w:90,  d:90,  h:200,color:"#b3e5fc"},
    {id:"washer",  name:"Стиралка",     ico:"🫧", kind:"furniture", w:60,  d:60,  h:85, color:"#eceff1"}
  ],
  "Электрика": [
    {id:"panel",   name:"Щиток",        ico:"🔲", kind:"symbol", scat:"el", color:"#ffb300"},
    {id:"outlet",  name:"Розетка",      ico:"⚡", kind:"symbol", scat:"el", color:"#ffb300"},
    {id:"outlet2", name:"Розетка 2x",   ico:"⚡", kind:"symbol", scat:"el", color:"#ffb300"},
    {id:"switch",  name:"Выключатель",  ico:"◉", kind:"symbol", scat:"el", color:"#ffb300"},
    {id:"light",   name:"Светильник",   ico:"💡", kind:"symbol", scat:"el", color:"#fff176"},
    {id:"lightC",  name:"Люстра",       ico:"✦", kind:"symbol", scat:"el", color:"#fff176"}
  ],
  "Вода / тепло": [
    {id:"water_in",name:"Подвод воды",  ico:"◆", kind:"symbol", scat:"wt", color:"#29b6f6"},
    {id:"drain",   name:"Слив",         ico:"▽", kind:"symbol", scat:"wt", color:"#26a69a"},
    {id:"mixer",   name:"Смеситель",    ico:"⊗", kind:"symbol", scat:"wt", color:"#29b6f6"},
    {id:"radiator",name:"Радиатор",     ico:"▤", kind:"furniture", w:80, d:10, h:50, color:"#eceff1"},
    {id:"boiler",  name:"Котёл/бойлер", ico:"⬢", kind:"furniture", w:45, d:35, h:80, color:"#cfd8dc"}
  ],
  "Озеленение": [
    {id:"tree",    name:"Дерево",       ico:"🌳", kind:"furniture", o3d:"tree",     w:400, d:400, h:520, color:"#4c8a3a"},
    {id:"tree_sm", name:"Саженец",      ico:"🌱", kind:"furniture", o3d:"tree",     w:180, d:180, h:260, color:"#5aa34a"},
    {id:"conifer", name:"Ель",          ico:"🌲", kind:"furniture", o3d:"conifer",  w:300, d:300, h:560, color:"#2f6b3a"},
    {id:"bush",    name:"Куст",         ico:"🪴", kind:"furniture", o3d:"bush",      w:110, d:110, h:90,  color:"#5f9e54"},
    {id:"hedge",   name:"Клумба",       ico:"🌷", kind:"furniture", o3d:"flowerbed", w:130, d:130, h:35,  color:"#c65c8a"}
  ],
  "Благоустройство": [
    {id:"gate",    name:"Ворота",       ico:"⛩", kind:"furniture", w:300, d:16,  h:180, color:"#7a6a55"},
    {id:"bench",   name:"Скамейка",     ico:"🪑", kind:"furniture", w:150, d:50,  h:45,  color:"#8d6e63"},
    {id:"lamp",    name:"Фонарь",       ico:"🏮", kind:"furniture", o3d:"lamp",  w:30, d:30,  h:300, color:"#ffd54f"},
    {id:"bbq",     name:"Мангал",       ico:"🔥", kind:"furniture", w:80,  d:50,  h:90,  color:"#555555"},
    {id:"gazebo",  name:"Беседка",      ico:"⛱", kind:"furniture", w:300, d:300, h:250, color:"#a1887f"},
    {id:"pool",    name:"Бассейн",      ico:"🏊", kind:"furniture", w:400, d:220, h:50,  color:"#39a0d8"},
    {id:"car",     name:"Машина",       ico:"🚗", kind:"furniture", w:185, d:440, h:150, color:"#607d8b"},
    {id:"well",    name:"Колодец",      ico:"⬢", kind:"furniture", w:100, d:100, h:120, color:"#90a4ae"}
  ]
};

/* быстрый поиск определения по id */
window.CATALOG_INDEX = (function(){
  var idx={};
  for(var cat in window.CATALOG){
    window.CATALOG[cat].forEach(function(it){ it.category=cat; idx[it.id]=it; });
  }
  return idx;
})();
