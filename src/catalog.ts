// A chapter's picture is also the collectible in the child's book.
export const places = ['grove', 'bakery', 'brook', 'den', 'concert'] as const
export type Place = (typeof places)[number]
export const chapters = {
  grove: [
    ['rabbit', 'Hello!', '森林朋友', '听听兔子、小猫和小鸭的名字。'],
    ['frog', 'Peekaboo!', '树丛捉迷藏', '先看，再找藏进树丛的动物。'],
    ['carrot', 'Hungry!', '喂小动物', '把胡萝卜、小鱼和橡子送给朋友。'],
  ],
  bakery: [
    ['bowl', 'Fruit salad', '水果沙拉', '听到水果名，放进碗里搅一搅。'],
    ['shake', 'Milkshake', '粉红奶昔', '加香蕉、草莓和牛奶，摇一摇。'],
    ['cake', 'Birthday', '生日蛋糕', '数三颗草莓，和布布一起吹蜡烛。'],
  ],
  brook: [
    ['boat', 'Little ducks', '小鸭上船', '送小鸭上船，听一、二、三，再说 Go。'],
    ['fish', 'Little fish', '彩色小鱼', '用城堡里听到的颜色找小鱼。'],
    ['frog', 'Jump!', '荷叶蹦蹦跳', '把小青蛙送到一、二、三号荷叶上。'],
  ],
  den: [
    ['teddy', 'High five!', '和布布击掌', '摸一摸鼻子和耳朵，再和布布击掌。'],
    ['soap', 'Wash up', '睡前洗漱', '洗爪子、擦一擦、刷刷牙。'],
    ['pillow', 'Good night', '晚安布布', '帮布布找睡前用品，再关灯说晚安。'],
  ],
  concert: [
    ['drum', 'My band', '小小乐队', '试奏鼓、铃铛和钢琴。'],
    ['bell', 'Echo', '听音接龙', '听一小段，再按刚才的顺序演奏。'],
    ['piano', 'Dance!', '身体节拍', '放下屏幕，一起拍手、跳跳、挥手和定住。'],
  ],
} as const
export const guide = {
  grove: ['rabbit', 'Peek', '森林捉迷藏', '找一个毛绒玩具，轮流藏起来，再问 Where’s the rabbit?'],
  bakery: [
    'strawberry',
    'Bake',
    '露米甜品屋',
    '吃水果时让孩子挑一种，说 Apple or banana? 等他用手指给你看。',
  ],
  brook: ['water', 'Count', '小河探险', '把三个积木当小鸭子，一个一个送上船，边放边数 One, two, three!'],
  den: ['dog', 'Bedtime', '布布小屋', '洗手时说 Wash! 擦干时说 Dry! 也可以让孩子来提醒你。'],
  concert: ['sing', 'Music', '月亮剧场', '你拍手两下，孩子跟着拍。说 Your turn! 再换孩子带节奏。'],
} as const
export const sheets = {
  friends: ['rabbit', 'cat', 'duck', 'frog', 'bird', 'squirrel', 'apple', 'banana', 'strawberry'],
  things: ['drum', 'bell', 'piano', 'teddy', 'pillow', 'book', 'soap', 'towel', 'toothbrush'],
  extra: ['cake', 'shake', 'bowl', 'carrot', 'fish', 'acorn', 'bush', 'boat', 'milk'],
} as const
export type Toy = (typeof sheets)[keyof typeof sheets][number]
export const reviewToys = Object.values(sheets)
  .flat()
  .filter((id) => id !== 'bush')
export const books = [
  ['duck', 'A Little Boat', '一只小船', 'duck', 'brook'],
  ['cake', 'A Birthday Wish', '生日愿望', 'cake', 'bakery'],
  ['sleep', 'Sweet Dreams', '做个好梦', 'teddy', 'den'],
] as const
export const isPlace = (value: string): value is Place => places.some((name) => name === value)
export const isLegacy = (value: string): value is 'magic' | 'rescue' =>
  value === 'magic' || value === 'rescue'

export type TripPicture = Exclude<Toy, 'bush'> | 'blue' | 'red' | 'go' | 'stop' | 'ducks' | 'clap' | 'hop'
type Stop = [Place | 'story' | 'magic' | 'rescue' | 'review', number, TripPicture]
type Trip = { name: string; stops: [Stop, Stop, Stop]; pairs: [TripPicture, TripPicture][]; idea: string }
export const trips: Trip[] = [
  {
    name: '森林朋友',
    stops: [
      ['grove', 0, 'rabbit'],
      ['grove', 1, 'frog'],
      ['grove', 2, 'carrot'],
    ],
    pairs: [
      ['rabbit', 'cat'],
      ['frog', 'bird'],
    ],
    idea: '轮流藏一只玩具，找到了就说 I see a rabbit!',
  },
  {
    name: '小河旅行',
    stops: [
      ['story', 0, 'duck'],
      ['brook', 0, 'boat'],
      ['brook', 2, 'frog'],
    ],
    pairs: [
      ['duck', 'ducks'],
      ['rabbit', 'frog'],
    ],
    idea: '用纸盒当船，问 One duck or two? 让孩子放一只或两只玩具。',
  },
  {
    name: '彩虹救援',
    stops: [
      ['magic', 0, 'blue'],
      ['brook', 1, 'fish'],
      ['rescue', 0, 'go'],
    ],
    pairs: [
      ['blue', 'red'],
      ['go', 'stop'],
    ],
    idea: '选一辆玩具车，说 I like red! 再换孩子指挥你出发和停车。',
  },
  {
    name: '美味下午茶',
    stops: [
      ['bakery', 0, 'bowl'],
      ['bakery', 1, 'shake'],
      ['review', 0, 'apple'],
    ],
    pairs: [
      ['apple', 'banana'],
      ['milk', 'shake'],
    ],
    idea: '用真实的水果开一家小店，轮流点单。An apple, please.',
  },
  {
    name: '生日派对',
    stops: [
      ['story', 1, 'cake'],
      ['bakery', 2, 'strawberry'],
      ['concert', 0, 'drum'],
    ],
    pairs: [
      ['cake', 'strawberry'],
      ['drum', 'piano'],
    ],
    idea: '为玩偶过生日，一起说 Happy birthday! 再给它分一块蛋糕。',
  },
  {
    name: '跟我动一动',
    stops: [
      ['concert', 1, 'bell'],
      ['concert', 2, 'clap'],
      ['den', 0, 'teddy'],
    ],
    pairs: [
      ['clap', 'hop'],
      ['drum', 'bell'],
    ],
    idea: '放下屏幕，听到 Clap 拍手，Jump 跳一跳，最后 High five!',
  },
  {
    name: '准备睡觉啦',
    stops: [
      ['den', 1, 'soap'],
      ['story', 2, 'book'],
      ['den', 2, 'pillow'],
    ],
    pairs: [
      ['book', 'pillow'],
      ['cat', 'teddy'],
    ],
    idea: '抱抱身边的小熊，对它说 Good night, teddy. 再互道晚安。',
  },
]
export type Route = { trip: number; step: number }

// Short rounds for the one-button start. Full adventures, conversations,
// books and the optional microphone stay available through the map.
export const rounds = [
  ['magic', 0, '冰雪魔法', '找颜色'],
  ['rescue', 0, '小狗救援', '出发和停车'],
  ['grove', 0, '森林朋友', '找小动物'],
  ['bakery', 0, '水果沙拉', '把水果放进碗里'],
  ['brook', 0, '小鸭上船', '数到三'],
  ['concert', 0, '小小乐队', '听听乐器'],
  ['den', 0, '和布布击掌', '认识五官和小爪子'],
  ['bakery', 1, '粉红奶昔', '加水果和牛奶'],
  ['den', 1, '洗漱时间', '照顾布布'],
  ['den', 2, '晚安布布', '找睡前用品'],
  ['song', 0, '拍手歌', '拍手、挥手、定住'],
  ['song', 1, '开车歌', '握好方向盘，听到 Stop 停车'],
  ['song', 2, '颜色歌', '蓝天、红玫瑰和黄太阳'],
] as const

// Saved rounds are identified by slot, never by their position in the menu.
// Insert a movement break without changing any of the ten existing IDs.
export const playOrder: readonly number[] = [0, 1, 11, 2, 3, 12, 4, 5, 10, 6, 7, 8, 9]
export const songSlots = rounds.flatMap(([name], i) => (name === 'song' ? [i] : []))
