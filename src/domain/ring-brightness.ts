// Peak RGB channel, not perceived luminance. Scale the whole palette together.
const channels=(color:string)=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16))
const peak=(colors:string[])=>Math.max(0,...colors.flatMap(channels))

export function ringLevel(colors:string[]){
  const max=peak(colors)
  return max ? Math.max(1, Math.round(max*100/255)) : 0
}

export function scaleRings(colors:string[],percent:number){
  const max=peak(colors)
  if(!max || percent===ringLevel(colors))return colors.slice()
  if(!Number.isInteger(percent) || percent<1 || percent>100)throw Error('Ring brightness must be 1 to 100')
  const gain=Math.round(percent*255/100)/max
  return colors.map(color=>'#'+channels(color).map(c=>Math.round(c*gain).toString(16).padStart(2,'0')).join(''))
}
