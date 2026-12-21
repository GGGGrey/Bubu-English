// Times are quarter notes from the first instrumental downbeat. Child turns
// are real spaces in the recording. Neither taps nor timers advance the score.
type Cue = 'clap' | 'wave' | 'freeze' | 'go' | 'stop' | 'blue' | 'red' | 'yellow' | 'finale'
export interface Bar {
  beat: number
  cue: Cue
  text: string
  zh: string
  starts: number[]
  echo: boolean
}
function phrase(
  beat: number,
  cue: Cue,
  text: string,
  zh: string,
  starts: number[] = [0],
  echo = false,
): Bar {
  return { beat, cue, text, zh, starts, echo }
}
const clap = (beat: number) =>
  phrase(beat, 'clap', 'Clap, clap, clap your hands!', '跟着拍三下', [0, 1, 2, 2.58, 3])
const wave = (beat: number) =>
  phrase(beat, 'wave', 'Wave, wave, wave hello!', '挥挥手，说你好', [0, 1, 2, 2.67])
const still = (beat: number) => [
  phrase(beat, 'clap', 'And…', '准备好'),
  phrase(beat + 1, 'freeze', 'Freeze!', '定住！'),
]
const dance = [
  phrase(0, 'clap', 'Come and sing with me!', '一起唱吧', [0.73, 1.11, 1.36, 1.91, 2.17]),
  clap(4),
  phrase(8, 'clap', 'Your turn!', '换你啦', [0.17, 0.74], true),
  phrase(9, 'clap', 'Clap, clap, clap!', '拍拍手', [0, 1, 2], true),
  wave(12),
  phrase(16, 'wave', 'Wave, wave, wave!', '换你挥挥手', [1, 2, 3], true),
  clap(20),
  ...still(24),
  wave(28),
  clap(32),
  wave(36),
  ...still(40),
  phrase(44, 'finale', 'Ta-da!', '一起鞠个躬'),
]
const drive = [
  phrase(0, 'go', "Let's drive!", '握好方向盘', [0.81, 1.29]),
  ...[4, 20, 36].flatMap((beat) => [
    phrase(beat, 'go', 'Go, go, go!', '出发喽！', [0, 1, 2]),
    ...(beat === 20
      ? [
          phrase(beat + 3.8, 'go', 'Your turn!', '换你啦', [0, 0.54], true),
          phrase(beat + 5, 'go', 'Go, go, go!', '跟着唱', [0, 1, 2], true),
        ]
      : [phrase(beat + 4.42, 'go', 'Off we go!', '我们出发啦！', [0, 0.65, 1])]),
    phrase(beat + 8, 'go', 'Roll, roll, roll!', '车轮转呀转', [0, 1, 2]),
    phrase(beat + 12, 'go', 'And…', '准备好'),
    phrase(beat + 13, 'stop', 'Stop!', '停车！'),
  ]),
  phrase(52, 'finale', 'Hooray!', '到啦！'),
]
const colors = [
  phrase(0, 'blue', 'Blue Sky', '蓝天'),
  ...[3, 27].flatMap((beat) => [
    phrase(beat, 'blue', 'Blue, blue sky.', '蓝蓝的天空', [0, 1, 1.84]),
    phrase(beat + 3.16, 'blue', 'Blue, blue sky.', '换你唱', [0.16, 1.03, 1.91], true),
    phrase(beat + 6, 'red', 'Red, red rose.', '红红的玫瑰', [0, 1, 2]),
    phrase(beat + 9.16, 'red', 'Red, red rose.', '换你唱', [0.16, 1.03, 1.91], true),
    phrase(beat + 12, 'yellow', 'Yellow, yellow sun!', '黄黄的太阳', [0, 1.06, 1.95]),
    phrase(beat + 15.28, 'yellow', 'Yellow, yellow sun!', '换你唱', [0.11, 1.11, 2.12], true),
    phrase(beat + 18, 'blue', 'Blue, red, yellow!', '蓝、红、黄', [0, 1.21, 2.12]),
  ]),
  phrase(51, 'finale', 'Beautiful!', '真漂亮！'),
]
export const scores = [
  {
    bpm: 102,
    beats: 47,
    bars: dance,
    art: ['concert'],
    intro: 'Clap! Wave! And freeze!',
    zh: '拍拍手，挥挥手，定住！',
    end: ['Take a bow!', 'end-dance', 'end-dance-zh'],
  },
  {
    bpm: 110,
    beats: 55,
    bars: drive,
    art: ['snow', 'jeep'],
    intro: 'Go, go, go… and stop!',
    zh: '一起开车，听口令停车！',
    end: ['We did it!', 'saved', 'saved-zh'],
  },
  {
    bpm: 108,
    beats: 54,
    bars: colors,
    art: ['meadow'],
    intro: 'Can you find the colors?',
    zh: '指一指蓝天、红花和黄太阳',
    end: ['We played together!', 'end-echo', 'end-echo-zh'],
  },
] as const
