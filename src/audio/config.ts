export type Track='A'|'B'
export type Mode='temporary'|'external'|'auto'

export const tracks = {
  A:{file:'date.mp3',temporary:'first-snow.mp3',level:1,offset:0,loop:true},
  B:{file:'katawaredoki.mp3',temporary:'unspoken-words.mp3',level:1,offset:0,loop:true}
}

export const sound = {
  musicMode:'auto' as Mode,
  master:.75, music:.35, effects:1,
  crossfade:5, fadeIn:3.5, fadeOut:4,
  wax:.12, paper:.16, book:.18, handwriting:.05,
  penEnabled:true
}

// Three-second slots in the locally rendered effects bank. Set a trim to zero to disable.
export const cues = {
  touch:[0,.16,'wax',1], release:[1,.33,'wax',1],
  rustle:[2,.49,'paper',.68], flap:[3,.82,'paper',.82],
  slide:[4,1.24,'paper',.8], open:[5,1.38,'book',.9],
  forward:[6,.78,'paper',.94], back:[7,.85,'paper',.94],
  pen:[8,2.6,'handwriting',1], close:[9,.73,'book',.95]
} as const
export type Cue=keyof typeof cues
