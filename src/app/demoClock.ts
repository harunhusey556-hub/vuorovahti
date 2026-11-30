// Demon kello lähtee valitusta kellonajasta (oletus 6.40) ja kulkee siitä eteenpäin, jotta tilanne ei riipu vuorokaudenajasta.
export const DEMO_START_MIN = 6 * 60 + 40
let startMin = DEMO_START_MIN
let setAt = 0

export function setDemoTime(min: number) {
  startMin = min
  setAt = performance.now()
}

export function demoNow(): Date {
  const now = new Date()
  now.setHours(0, startMin, 0, 0)
  return new Date(now.getTime() + performance.now() - setAt)
}
