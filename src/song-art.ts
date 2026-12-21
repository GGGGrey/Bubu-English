import { icon } from './art'

const paint = (key: string, a: string, b: string, c: string) =>
  `<radialGradient id="${key}" cx=".39" cy=".23" r=".8"><stop stop-color="${a}"/><stop offset=".65" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`
function hand(side: string) {
  return `<svg class="mitten ${side}" viewBox="0 0 120 145" aria-hidden="true">
  <defs>${paint(side + 'skin', '#fff4b9', '#ffcd78', '#ec8342')}${paint(side + 'sleeve', '#d8b2ff', '#a265ee', '#6b35bf')}</defs>
  <g stroke="#fff2cf" stroke-width="5" stroke-linejoin="round">
  <path fill="url(#${side}skin)" d="M35 110Q24 98 20 83L9 57Q5 43 16 42Q22 41 30 55L20 24Q18 14 26 12Q34 10 38 22L46 44L41 14Q40 3 50 3Q57 2 60 13L65 42L67 17Q67 7 75 7Q85 6 85 18L84 49L91 32Q96 21 104 25Q112 28 106 43L97 78Q94 101 77 112Z"/>
  <rect x="27" y="100" width="62" height="34" rx="14" transform="rotate(7 58 117)" fill="url(#${side}sleeve)"/></g>
  <g stroke-linecap="round" fill="none" stroke-width="4"><path d="M32 59Q55 58 60 83M43 84Q56 93 73 83" stroke="#e78441" opacity=".61"/>
  <path d="M27 20l5 15M48 12l2 12M75 15v12M36 110l13 2" stroke="#fff" opacity=".77"/></g>
  <path d="M60 105l4 8 9 2-7 5 1 9-8-5-8 3 2-9-6-7 9 1Z" fill="#ffdf57" stroke="#ffffd5" stroke-width="1.6"/></svg>`
}
const gestures = `<div class="gesture">${hand('left-palm')}${hand('right-palm')}
 <span class="impact">${icon('star')}</span><span class="icy">${icon('flake')}</span></div>`

const driver = `<div class="rolling-car"><i class="shadow"></i><span class="chassis"><span class="jeep-art"></span>
  <span class="wheel back"><i></i></span><span class="wheel front"><i></i></span></span></div>
  <div class="traffic-post"><div><span>${icon('play')}${icon('stop')}${icon('star')}</span></div></div>`

const face = `<g fill="#63322c"><ellipse cx="82" cy="106" rx="5" ry="7"/><ellipse cx="127" cy="106" rx="5" ry="7"/></g>
  <g fill="white"><circle cx="80.5" cy="103" r="1.8"/><circle cx="125.5" cy="103" r="1.8"/></g>
  <path d="M95 114Q105 129 115 114" fill="none" stroke="#713132" stroke-width="4" stroke-linecap="round"/>
  <g fill="#ff705c" opacity=".62"><ellipse cx="69" cy="117" rx="9" ry="5"/><ellipse cx="140" cy="117" rx="9" ry="5"/></g>`
const sun = `<svg class="sun" viewBox="0 0 210 210" aria-hidden="true"><defs>${paint('ray', '#fffda1', '#ffdf34', '#ff9b16')}${paint('gold', '#ffffa8', '#ffe32c', '#ffae18')}</defs>
  <g class="rays">${Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30} 105 105)" d="M91 36Q105 -24 119 36Q108 48 91 36" fill="url(#ray)" stroke="#fff4a3" stroke-width="2.5"/>`).join('')}</g>
  <circle cx="105" cy="105" r="64" fill="url(#gold)" stroke="#fff3a0" stroke-width="4"/>
  <path d="M62 79Q69 65 85 60" fill="none" stroke="#ffffef" stroke-width="8" opacity=".85" stroke-linecap="round"/>${face}</svg>`
const rose = `<svg class="rose" viewBox="0 0 210 210" aria-hidden="true"><defs>
  ${paint('leaf', '#bde76a', '#6bbc27', '#16804d')}${paint('petal', '#ff636e', '#ff1c3b', '#bb032c')}${paint('rosebud', '#ff96a1', '#fc2a51', '#a70025')}</defs>
  <g fill="url(#leaf)" stroke="#fff6d4" stroke-width="3.4"><path d="M106 194Q116 165 102 113L90 118Q106 158 92 195Z"/>
  <path d="M101 178Q85 135 38 147Q41 193 101 178ZM103 162Q109 123 165 130Q160 174 103 162Z"/></g>
  <path d="M58 156Q76 159 91 173M115 157L148 138" fill="none" stroke="#288e40" stroke-width="3" stroke-linecap="round"/>
  <g stroke="#ffb3a6" stroke-width="2.4"><path fill="url(#rosebud)" d="M43 78C30 45 49 23 77 23Q117 -8 155 29Q192 32 172 86Z"/>
  <path fill="url(#petal)" d="M62 85Q42 30 94 27Q147 17 152 54Q159 94 62 85Z"/>
  <path fill="url(#rosebud)" d="M129 63Q109 84 86 63Q67 45 101 39Q118 35 125 46Q122 58 101 56Q122 69 129 63"/>
  <path fill="url(#petal)" d="M108 135Q157 125 163 68Q112 77 52 38Q18 28 26 70Q37 130 108 135Z"/>
  <path fill="url(#petal)" d="M68 129Q106 155 144 126Q183 102 183 50Q182 27 153 46Q127 66 95 75Q53 89 68 129Z"/></g>
  <path d="M42 53Q38 72 51 86M111 83L137 71" stroke="#ffa19d" opacity=".69" stroke-width="6" fill="none" stroke-linecap="round"/>
  <g transform="translate(51 41) scale(.63)">${face}</g></svg>`
const sky = `<svg class="sky" viewBox="0 0 210 210" aria-hidden="true">
  <defs>${paint('sky-blue', '#5edaff', '#1586ff', '#244adc')}${paint('cloud', '#fff', '#f3feff', '#a2ddff')}</defs>
  <circle cx="105" cy="105" r="88" stroke="#edfaff" stroke-width="5" fill="url(#sky-blue)"/>
  <path d="M57 126C96 120 97 65 57 64C22 67 55 125 119 82" stroke-width="3.6" stroke-dasharray="6 9" fill="none" stroke-linecap="round" stroke="#fff"/>
  <path fill="#faffff" stroke="#e8feff" stroke-linejoin="round" stroke-width="4" d="M86 56L169 36L146 101L126 79L109 91L110 69Z"/>
  <path fill="#8ad2ff" d="M109 70L163 41L118 80L110 91Z"/><path d="M110 91L118 79L126 82Z" fill="#449ce2"/>
  <path d="M40 156C4 157 -4 118 26 113C33 89 66 86 75 119C104 115 114 155 79 156Z" fill="url(#cloud)" stroke="white" stroke-width="3"/>
  <path d="M139 170C114 169 115 143 133 141C138 120 163 117 173 133Q204 128 202 152Q201 169 187 170Z" fill="url(#cloud)" stroke="white" stroke-width="3"/></svg>`
export const stages = [gestures, driver, `<div class="colors">${sky}${rose}${sun}</div>`]
