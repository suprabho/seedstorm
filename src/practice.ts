import type { BuildingId, WonderId } from './town'
import { BASE, apply, barrierLabel, barrierSum, between, freshRoad, gateSum, greedy, makePair, makeStone, pick, rng, shuffle, solve, tidy, type Barrier, type CurveKind, type Gate, type Kit, type Rng, type Road, type Stage } from './math'

/** One obstacle: a gate of these kinds, a wall of these three stones, a curve, or a gate that can lift you above zero. */
type Part = { gate: string[] } | { wall: [Barrier['kind'], Barrier['kind'], Barrier['kind']] } | { curve: CurveKind } | 'climb'
type PlotId = BuildingId | WonderId
export type Practice = {
  id: string; name: string; hint: string
  start: [number, number]; parts: Part[]
  ahead?: boolean // taking the biggest number each time must fail, and the card lists the whole road first
  needs?: (r: Road) => boolean // what a road has to have before it is offered
  /** Whether a full road calls for this skill. */
  used: (r: Road, kit: Kit) => boolean
}
const NUMBERS = ['add', 'times', 'timesAdd', 'addTimes']
const hasGate = (...kinds: string[]) => (r: Road) => r.stages.some(s => s.type === 'gate' && s.options.some(o => kinds.includes(o.kind)))
const hasStone = (...kinds: string[]) => (r: Road) => r.stages.some(s => s.type === 'wall' && s.options.some(o => kinds.includes(o.kind)))
const freeStone = (r: Road) => r.best.some(s => s.type === 'wall' && s.after === s.before)
const decimals = (r: Road) => r.best.some(s => !Number.isInteger(s.after))
/** Lines and bends are the first curves on the road. Once waves arrive too, any curve will do, so waves aren't crowded out. */
const hasCurve = (kind: CurveKind) => (r: Road, kit: Kit) => r.stages.some(s => s.type === 'curve' && (s.kind === kind || kit.curves.length > 2))

/**
 * Five short challenges on the way to each building, one for each stone of the path that leads to it. Most of them practise what the
 * building before it taught. To change a set, edit its list. Progress is kept by id, so steps can be reordered or moved without losing it.
 */
export const PRACTICE: Record<PlotId, Practice[]> = {
  granary: [
    { id: 'grow', name: 'Add or multiply', hint: 'Work out which side leaves you with more. With 12 shapes, + 10 beats × 1.5.', start: [6, 20], parts: [{ gate: ['add', 'times'] }, { gate: ['add', 'times'] }, { gate: ['add', 'times'] }], used: hasGate('add', 'times') },
    { id: 'brackets', name: 'Brackets', hint: '2(n + 5) doubles the 5 as well. 2n + 5 does not.', start: [6, 20], parts: [{ gate: ['timesAdd', 'addTimes'] }, { gate: ['timesAdd', 'addTimes', 'add'] }, { gate: ['timesAdd', 'addTimes'] }], used: hasGate('timesAdd', 'addTimes') },
    { id: 'stones', name: 'Stone prices', hint: 'Basalt takes the number on it. Marble takes a fraction of your count. Break the cheapest.', start: [60, 140], parts: [{ wall: ['basalt', 'basalt', 'marble'] }, { gate: ['add', 'times'] }, { wall: ['basalt', 'marble', 'marble'] }], used: hasStone('basalt', 'marble') },
    { id: 'geodes', name: 'Free geodes', hint: 'A geode is free if your count divides exactly by its number. With 24 shapes, ÷6 is free.', start: [20, 60], needs: freeStone, parts: [{ wall: ['geode', 'geode', 'geode'] }, { gate: ['add', 'times'] }, { wall: ['geode', 'geode', 'basalt'] }], used: hasStone('geode') },
    { id: 'lines', name: 'Straight lines', hint: 'Set the slope so your path hits the most stones, then launch. Hit 12 to double.', start: [15, 40], parts: [{ curve: 'line' }, { gate: ['add', 'times'] }, { curve: 'line' }], used: hasCurve('line') },
  ],
  aqueduct: [
    { id: 'percents', name: 'Percentages', hint: '+ 50% adds half of what you have. With 40 shapes, that is 20 more.', start: [12, 40], parts: [{ gate: ['percent', 'add'] }, { gate: ['percent', 'times'] }, { gate: ['percent', 'add'] }], used: hasGate('percent') },
    { id: 'halving', name: 'Halve, then add', hint: 'n/2 + 30 halves your count first. With 20 shapes it gives 40.', start: [12, 40], parts: [{ gate: ['half', 'times'] }, { gate: ['half', 'add'] }, { gate: ['half', 'times'] }], used: hasGate('half') },
    { id: 'sandstone', name: 'Sandstone', hint: 'It takes its percentage twice or more, each time from what is left. Two lots of 10% take 19%, not 20%.', start: [80, 200], parts: [{ wall: ['sandstone', 'sandstone', 'basalt'] }, { gate: ['percent', 'add'] }, { wall: ['sandstone', 'marble', 'basalt'] }], used: hasStone('sandstone') },
    { id: 'fractions', name: 'Compare fractions', hint: 'Every stone here is marble, so the smallest fraction costs least. 2/7 is less than 1/3.', start: [80, 200], parts: [{ wall: ['marble', 'marble', 'marble'] }, { wall: ['marble', 'marble', 'marble'] }, { wall: ['marble', 'marble', 'marble'] }], used: hasStone('marble') },
    { id: 'less', name: 'Take away first', hint: '3(n − 10) suits a big swarm, not a small one. With 15 shapes it leaves you at 15.', start: [12, 30], parts: [{ gate: ['less', 'add'] }, { gate: ['less', 'times'] }, { gate: ['less', 'add'] }], used: hasGate('less') },
  ],
  orchard: [
    { id: 'squares', name: 'Square gates', hint: 'n² ÷ 10 is your count times itself, then divided by 10. With 20 shapes it gives 40.', start: [10, 30], parts: [{ gate: ['square', 'times'] }, { gate: ['square', 'add'] }, { gate: ['square', 'times'] }], used: hasGate('square') },
    { id: 'roots', name: 'Square roots', hint: '√n is the number that makes n when multiplied by itself. √25 is 5, so 8√n gives 40.', start: [16, 64], parts: [{ gate: ['root', 'times'] }, { gate: ['root', 'add'] }, { gate: ['root', 'times'] }], used: hasGate('root') },
    { id: 'takeFrom', name: 'Take it from a number', hint: '100 − n gives more when you have less. With 30 shapes it gives 70.', start: [12, 30], parts: [{ gate: ['from', 'times'] }, { gate: ['from', 'add'] }, { gate: ['from', 'addTimes'] }], used: hasGate('from') },
    { id: 'pyrite', name: 'Pyrite', hint: 'It takes a square number. 7² is 49.', start: [60, 160], parts: [{ wall: ['pyrite', 'pyrite', 'marble'] }, { gate: ['add', 'times'] }, { wall: ['pyrite', 'basalt', 'marble'] }], used: hasStone('pyrite') },
    { id: 'bends', name: 'Curves that bend', hint: '“Bend” sets how sharply the path turns. “Level at” sets where it comes back in line with your start.', start: [15, 40], parts: [{ curve: 'parabola' }, { gate: NUMBERS }, { curve: 'parabola' }], used: hasCurve('parabola') },
  ],
  lighthouse: [
    { id: 'powers', name: 'Powers', hint: '(3/2)² is 3/2 × 3/2, which is 2.25. 1.1⁵ is five lots of × 1.1, about 1.61.', start: [12, 40], parts: [{ gate: ['power', 'times'] }, { gate: ['power', 'add'] }, { gate: ['power', 'times'] }], used: hasGate('power') },
    { id: 'logs', name: 'Logarithms', hint: 'log₂ n asks how many times 2 is multiplied to make n. log₂ 32 is 5, because 2⁵ is 32.', start: [16, 64], parts: [{ gate: ['log', 'times'] }, { gate: ['log', 'add'] }, { gate: ['log', 'times'] }], used: hasGate('log') },
    { id: 'ice', name: 'Ice', hint: '3 log₂ 64 takes 18, because log₂ 64 is 6.', start: [80, 200], parts: [{ wall: ['ice', 'ice', 'basalt'] }, { gate: ['add', 'times'] }, { wall: ['ice', 'marble', 'basalt'] }], used: hasStone('ice') },
    { id: 'climb', name: 'Below zero', hint: 'You start below zero, where multiplying takes you further down. Get above zero first.', start: [-20, -6], parts: ['climb', { gate: NUMBERS }, { gate: NUMBERS }], used: hasGate('less') },
    { id: 'halves', name: 'Decimal counts', hint: '7 × 1.5 is 10.5. Only a whole number can get a free geode.', start: [7, 21], needs: decimals, parts: [{ gate: ['times', 'add'] }, { wall: ['geode', 'marble', 'basalt'] }, { gate: ['times', 'addTimes'] }], used: decimals },
  ],
  observatory: [
    { id: 'waves', name: 'Waves', hint: '“Height” sets how far the wave swings. “Ripples” sets how often. Match both to the stones.', start: [15, 40], parts: [{ curve: 'sine' }, { gate: ['add', 'times'] }, { curve: 'sine' }], used: hasCurve('sine') },
    { id: 'cheapest', name: 'Three kinds of stone', hint: 'Price all three stones before you pick one.', start: [40, 100], parts: [{ wall: ['basalt', 'marble', 'geode'] }, { gate: NUMBERS }, { wall: ['basalt', 'marble', 'geode'] }], used: hasStone('basalt', 'marble', 'geode') },
    { id: 'setup', name: 'Set up a geode', hint: 'Choose the gate that makes a geode free, even if it gives you less at first.', start: [12, 40], ahead: true, needs: freeStone, parts: [{ gate: NUMBERS }, { wall: ['geode', 'geode', 'basalt'] }, { gate: NUMBERS }], used: hasStone('geode') },
    { id: 'launch', name: 'Grow, then launch', hint: 'A bigger swarm cuts a wider path, so grow first and then aim.', start: [15, 40], parts: [{ gate: NUMBERS }, { gate: NUMBERS }, { curve: 'line' }], used: r => r.stages.findIndex(s => s.type === 'curve') > r.stages.findIndex(s => s.type === 'gate') },
    { id: 'waveAfter', name: 'Choose, then ride', hint: 'Keep as many shapes as you can at the wall. A bigger swarm cuts a wider wave.', start: [60, 140], parts: [{ wall: ['basalt', 'marble', 'geode'] }, { gate: ['power', 'times'] }, { curve: 'sine' }], used: hasCurve('sine') },
  ],
  weatherTower: [
    { id: 'slopes', name: 'Derivatives', hint: 'The dash means the slope. n² becomes 2n, and 8n becomes 8, so (n² + 8n)′ is 2n + 8.', start: [8, 30], parts: [{ gate: ['slope', 'times'] }, { gate: ['slope', 'add'] }, { gate: ['slope', 'times'] }], used: hasGate('slope') },
    { id: 'areas', name: 'Integrals', hint: '∫₀ⁿ x dx is the area of a triangle n wide and n tall: n² ÷ 2.', start: [12, 30], parts: [{ gate: ['integral', 'times'] }, { gate: ['integral', 'add'] }, { gate: ['integral', 'times'] }], used: hasGate('integral') },
    { id: 'slopeArea', name: 'Slope or area', hint: 'Work out both. The slope grows steadily, and the area grows faster as you do.', start: [12, 30], parts: [{ gate: ['integral', 'slope'] }, { wall: ['basalt', 'marble', 'geode'] }, { gate: ['slope', 'integral'] }], used: hasGate('slope', 'integral') },
    { id: 'siege', name: 'Stone after stone', hint: 'Nothing here helps you grow. Lose as little as you can at each wall.', start: [120, 240], parts: [{ wall: ['basalt', 'marble', 'marble'] }, { wall: ['basalt', 'marble', 'geode'] }, { wall: ['basalt', 'basalt', 'marble'] }], used: hasStone('basalt', 'marble', 'geode') },
    { id: 'curves', name: 'Two curves', hint: 'Where you stand when you arrive is where the curve starts.', start: [20, 60], parts: [{ curve: 'parabola' }, { gate: NUMBERS }, { curve: 'line' }], used: r => r.stages.filter(s => s.type === 'curve').length > 1 },
  ],
  library: [
    { id: 'choosing', name: 'Ways to choose', hint: 'C(5,2) is how many pairs you can pick from 5 things: 5 × 4 ÷ 2 = 10.', start: [12, 40], parts: [{ gate: ['choose', 'times'] }, { gate: ['choose', 'add'] }, { gate: ['choose', 'times'] }], used: hasGate('choose') },
    { id: 'primes', name: 'Prime counts', hint: 'Obsidian is free if your count is prime. 29 is prime. 27 is not, because 3 × 9 makes 27.', start: [20, 60], needs: freeStone, parts: [{ wall: ['obsidian', 'geode', 'basalt'] }, { gate: ['add', 'timesAdd'] }, { wall: ['obsidian', 'geode', 'marble'] }], used: hasStone('obsidian') },
    { id: 'makePrime', name: 'Land on a prime', hint: 'Choose the gate that makes the obsidian free, even if it gives you less at first.', start: [8, 24], ahead: true, needs: freeStone, parts: [{ gate: ['add', 'timesAdd'] }, { wall: ['obsidian', 'obsidian', 'geode'] }], used: hasStone('obsidian') },
    { id: 'chances', name: 'Choose or grow', hint: 'C(m,k) is a fixed number to add. A power grows with your count.', start: [12, 40], parts: [{ gate: ['choose', 'power'] }, { wall: ['sandstone', 'marble', 'basalt'] }, { gate: ['choose', 'percent'] }], used: hasGate('choose', 'power') },
    { id: 'threeRules', name: 'Free, or a price', hint: 'Check for a free stone first. Then compare what the others take.', start: [40, 100], parts: [{ wall: ['obsidian', 'geode', 'sandstone'] }, { gate: ['add', 'times'] }, { wall: ['obsidian', 'geode', 'pyrite'] }], used: hasStone('obsidian', 'geode') },
  ],
  garden: [
    { id: 'mixPercent', name: 'Percent or power', hint: 'Turn both into one multiplier. + 60% is × 1.6, and (5/4)² is about × 1.56.', start: [20, 60], parts: [{ gate: ['power', 'percent'] }, { gate: ['percent', 'times'] }, { gate: ['power', 'percent'] }], used: hasGate('percent', 'power') },
    { id: 'mixSquares', name: 'Squares and roots', hint: 'Squares suit a big count. Roots suit a small one.', start: [10, 30], parts: [{ gate: ['square', 'root'] }, { wall: ['pyrite', 'basalt', 'marble'] }, { gate: ['root', 'square'] }], used: hasGate('square', 'root') },
    { id: 'mixFrost', name: 'Ice and sandstone', hint: 'Price every stone before you pick one.', start: [80, 200], parts: [{ wall: ['ice', 'sandstone', 'marble'] }, { gate: ['half', 'times'] }, { wall: ['ice', 'sandstone', 'pyrite'] }], used: hasStone('ice', 'sandstone') },
    { id: 'mixCurves', name: 'A line, then a wave', hint: 'Hit 12 stones on each curve to double twice.', start: [15, 40], parts: [{ curve: 'line' }, { gate: ['percent', 'add'] }, { curve: 'sine' }], used: hasCurve('line') },
    { id: 'mixGrowth', name: 'Grow three ways', hint: 'Work out both sides exactly. They are close.', start: [12, 40], parts: [{ gate: ['log', 'percent'] }, { gate: ['power', 'addTimes'] }, { gate: ['integral', 'times'] }], used: hasGate('log', 'integral', 'power') },
  ],
  stepwell: [
    { id: 'stepBig', name: 'Big stones', hint: 'Every wall costs a lot here. Find the cheapest way through.', start: [150, 300], parts: [{ wall: ['pyrite', 'ice', 'sandstone'] }, { wall: ['marble', 'sandstone', 'basalt'] }, { wall: ['ice', 'pyrite', 'marble'] }], used: hasStone('pyrite', 'ice', 'sandstone') },
    { id: 'stepFlip', name: 'Small, then flipped', hint: 'A number minus n rewards a small count. Read both gates before you choose.', start: [12, 30], parts: [{ gate: ['from', 'half'] }, { gate: ['less', 'times'] }, { gate: ['from', 'add'] }], used: hasGate('from', 'less') },
    { id: 'stepFree', name: 'Plan for free', hint: 'Look at the wall first, then choose the gate that makes a stone free.', start: [12, 40], ahead: true, needs: freeStone, parts: [{ gate: NUMBERS }, { wall: ['geode', 'geode', 'obsidian'] }, { gate: NUMBERS }], used: hasStone('geode', 'obsidian') },
    { id: 'stepBend', name: 'Bend, then break', hint: 'Double on the curve, then spend as little as you can.', start: [20, 50], parts: [{ curve: 'parabola' }, { wall: ['marble', 'sandstone', 'basalt'] }, { gate: ['percent', 'add'] }], used: hasCurve('parabola') },
    { id: 'stepCount', name: 'Count the ways', hint: 'C(6,2) is 6 × 5 ÷ 2 = 15. C(6,3) is 20.', start: [12, 40], parts: [{ gate: ['choose', 'percent'] }, { gate: ['choose', 'slope'] }, { gate: ['choose', 'half'] }], used: hasGate('choose') },
  ],
  planetarium: [
    { id: 'starSlopes', name: 'Slopes and squares', hint: 'n² ÷ k overtakes 2n + k once your count is big enough.', start: [12, 30], parts: [{ gate: ['slope', 'square'] }, { gate: ['integral', 'addTimes'] }, { gate: ['slope', 'square'] }], used: hasGate('slope', 'square', 'integral') },
    { id: 'starPrimes', name: 'Primes and powers', hint: 'A power often leaves a decimal, and a decimal is never prime.', start: [20, 60], parts: [{ wall: ['obsidian', 'pyrite', 'basalt'] }, { gate: ['power', 'add'] }, { wall: ['obsidian', 'geode', 'marble'] }], used: hasStone('obsidian') },
    { id: 'starWaves', name: 'Two waves', hint: 'Set the ripples first, and then the height.', start: [20, 50], parts: [{ curve: 'sine' }, { wall: ['marble', 'ice', 'basalt'] }, { curve: 'sine' }], used: hasCurve('sine') },
    { id: 'starPlan', name: 'Think ahead', hint: 'Read the whole road before you start. The biggest number is not always right.', start: [15, 40], ahead: true, needs: freeStone, parts: [{ gate: ['add', 'times'] }, { wall: ['geode', 'geode', 'obsidian'] }, { gate: ['percent', 'times'] }], used: hasStone('geode', 'obsidian') },
    { id: 'starAll', name: 'Everything at once', hint: 'A gate, a wall and a curve. Take each one slowly.', start: [20, 50], parts: [{ gate: ['log', 'power'] }, { wall: ['ice', 'pyrite', 'sandstone'] }, { curve: 'parabola' }], used: hasGate('log', 'power') },
  ],
  workshop: [
    { id: 'shopRoots', name: 'Roots or logs', hint: 'Both grow slowly. √64 is 8 and log₂ 64 is 6, so look at the number in front.', start: [16, 64], parts: [{ gate: ['log', 'root'] }, { gate: ['times', 'add'] }, { gate: ['root', 'log'] }], used: hasGate('log', 'root') },
    { id: 'shopWalls', name: 'Three rules at once', hint: 'A square, a logarithm and a prime check. Turn each one into a number first.', start: [60, 160], parts: [{ wall: ['pyrite', 'ice', 'obsidian'] }, { gate: ['add', 'times'] }, { wall: ['ice', 'obsidian', 'pyrite'] }], used: hasStone('pyrite', 'ice', 'obsidian') },
    { id: 'shopFlip', name: 'Square or subtract', hint: 'n² ÷ k rewards a big count. k − n rewards a small one.', start: [12, 30], parts: [{ gate: ['square', 'from'] }, { gate: ['percent', 'times'] }, { gate: ['from', 'square'] }], used: hasGate('square', 'from') },
    { id: 'shopArea', name: 'Area or power', hint: '∫₀ⁿ x dx is n² ÷ 2. A power multiplies by the same amount whatever your count.', start: [12, 30], parts: [{ gate: ['integral', 'power'] }, { gate: ['slope', 'percent'] }, { gate: ['power', 'integral'] }], used: hasGate('integral', 'power', 'slope') },
    { id: 'shopArc', name: 'Curve, then save', hint: 'Double on the bend, then give away as little as you can.', start: [30, 70], parts: [{ curve: 'parabola' }, { wall: ['sandstone', 'ice', 'marble'] }, { gate: ['choose', 'percent'] }], used: r => r.stages.some(s => s.type === 'curve') && hasGate('choose', 'percent')(r) },
  ],
  clockTower: [
    { id: 'cubes', name: 'Cube stones', hint: 'Halite takes a cube number. 4³ is 4 × 4 × 4 = 64.', start: [100, 300], parts: [{ wall: ['halite', 'halite', 'marble'] }, { gate: ['add', 'times'] }, { wall: ['halite', 'basalt', 'marble'] }], used: hasStone('halite') },
    { id: 'cubeSquare', name: 'Cubes or squares', hint: 'A small cube can beat a big square. 4³ is 64, and 9² is 81.', start: [120, 300], parts: [{ wall: ['halite', 'pyrite', 'pyrite'] }, { gate: ['percent', 'add'] }, { wall: ['pyrite', 'halite', 'sandstone'] }], used: hasStone('halite', 'pyrite') },
    { id: 'cubeGrow', name: 'Grow past a cube', hint: 'A cube takes the same from everyone, so it hurts less when you are big.', start: [40, 90], parts: [{ gate: ['times', 'timesAdd'] }, { gate: ['percent', 'add'] }, { wall: ['halite', 'marble', 'sandstone'] }], used: hasStone('halite', 'marble', 'sandstone') },
    { id: 'cubeFree', name: 'Free, or a cube', hint: 'Check for a free stone first. If there is none, compare the prices.', start: [60, 150], needs: freeStone, parts: [{ wall: ['geode', 'obsidian', 'halite'] }, { gate: ['add', 'timesAdd'] }, { wall: ['geode', 'halite', 'marble'] }], used: hasStone('geode', 'obsidian') },
    { id: 'cubeWave', name: 'Ride, then break', hint: 'Double on the wave first. Then find the cheapest stone.', start: [50, 120], parts: [{ curve: 'sine' }, { wall: ['halite', 'pyrite', 'ice'] }, { gate: ['power', 'times'] }], used: r => r.stages.some(s => s.type === 'curve') && hasStone('halite', 'pyrite', 'ice')(r) },
  ],
  pyramid: [
    { id: 'leftover', name: 'What is left over', hint: '23 mod 7 is what remains after taking out all the sevens: 23 − 21 = 2. Amber takes that, times its number.', start: [30, 90], parts: [{ wall: ['amber', 'amber', 'basalt'] }, { gate: ['add', 'times'] }, { wall: ['amber', 'amber', 'marble'] }], used: hasStone('amber') },
    { id: 'evenly', name: 'Nothing left over', hint: 'If your count divides exactly, the remainder is 0 and amber is free.', start: [30, 90], needs: freeStone, parts: [{ wall: ['amber', 'amber', 'amber'] }, { gate: ['add', 'timesAdd'] }, { wall: ['amber', 'amber', 'basalt'] }], used: hasStone('amber') },
    { id: 'aimAmber', name: 'Make it divide', hint: 'A count that divides exactly gets past a geode or amber for free. Choose the gate that sets it up, even if it gives you less at first.', start: [12, 40], ahead: true, needs: freeStone, parts: [{ gate: NUMBERS }, { wall: ['amber', 'geode', 'basalt'] }, { gate: NUMBERS }], used: hasStone('amber', 'geode') },
    { id: 'amberGeode', name: 'Amber or geode', hint: 'A near miss on a geode costs the full price. On amber it can cost a little or a lot.', start: [40, 120], parts: [{ wall: ['amber', 'geode', 'basalt'] }, { gate: ['add', 'addTimes'] }, { wall: ['amber', 'geode', 'halite'] }], used: hasStone('amber', 'geode') },
    { id: 'amberLine', name: 'Line, then leftovers', hint: 'Hit 12 stones to double. Then work out each remainder.', start: [20, 60], parts: [{ curve: 'line' }, { wall: ['amber', 'marble', 'basalt'] }, { gate: ['add', 'times'] }], used: r => r.stages.some(s => s.type === 'curve') && hasStone('amber', 'marble')(r) },
  ],
  signalHouse: [
    { id: 'sums', name: 'Add them all up', hint: '∑ₖ₌₁¹⁰ k means 1 + 2 + … + 10. Pair the ends: five pairs of 11, which is 55.', start: [20, 60], parts: [{ gate: ['sum', 'times'] }, { gate: ['sum', 'add'] }, { gate: ['sum', 'times'] }], used: hasGate('sum') },
    { id: 'sumPercent', name: 'Sum or percent', hint: '∑ₖ₌₁¹⁶ k is 16 × 17 ÷ 2, which is 136. Compare it with a share of your count.', start: [30, 80], parts: [{ gate: ['sum', 'percent'] }, { gate: ['sum', 'half'] }, { gate: ['sum', 'percent'] }], used: hasGate('sum', 'percent') },
    { id: 'sumWays', name: 'Two ways to count', hint: 'C(8,2) is 28, and ∑ₖ₌₁⁷ k is 28 too. That is no accident.', start: [20, 60], parts: [{ gate: ['sum', 'choose'] }, { wall: ['amber', 'marble', 'basalt'] }, { gate: ['choose', 'sum'] }], used: hasGate('sum', 'choose') },
    { id: 'sumPlan', name: 'Sum up to free', hint: 'Choose the gate that makes a stone free, even if it gives you less at first.', start: [15, 50], ahead: true, needs: freeStone, parts: [{ gate: ['sum', 'add'] }, { wall: ['geode', 'amber', 'basalt'] }, { gate: ['add', 'times'] }], used: hasStone('geode', 'amber') },
    { id: 'sumPower', name: 'Sum or power', hint: 'The sum is a fixed number to add. The power grows with your count.', start: [20, 60], parts: [{ gate: ['sum', 'power'] }, { wall: ['halite', 'marble', 'amber'] }, { gate: ['power', 'sum'] }], used: hasGate('sum', 'power') },
  ],
  loom: [
    { id: 'lampGates', name: 'Read the lamps', hint: 'The small ₂ means binary. From the right, the places are worth 1, 2, 4, 8, … so 1101₂ is 8 + 4 + 1 = 13.', start: [12, 40], parts: [{ gate: ['binary', 'times'] }, { gate: ['binary', 'add'] }, { gate: ['binary', 'times'] }], used: hasGate('binary') },
    { id: 'lampLength', name: 'Count the places', hint: 'One more place doubles what the first 1 is worth. 10000₂ is 16, and 100000₂ is 32.', start: [30, 90], parts: [{ gate: ['binary', 'percent'] }, { gate: ['binary', 'addTimes'] }, { gate: ['binary', 'percent'] }], used: hasGate('binary', 'percent') },
    { id: 'lampSum', name: 'Binary or a sum', hint: '11100₂ is 16 + 8 + 4, which is 28. ∑ₖ₌₁⁷ k is 28 too.', start: [20, 60], parts: [{ gate: ['binary', 'sum'] }, { wall: ['amber', 'marble', 'basalt'] }, { gate: ['sum', 'binary'] }], used: hasGate('binary', 'sum') },
    { id: 'lampPlan', name: 'Light the way', hint: 'Choose the gate that makes a stone free, even if it gives you less at first.', start: [12, 40], ahead: true, needs: freeStone, parts: [{ gate: ['binary', 'add'] }, { wall: ['geode', 'amber', 'basalt'] }, { gate: NUMBERS }], used: hasStone('geode', 'amber') },
    { id: 'lampLine', name: 'Lamps, then launch', hint: 'Grow with the lamps first. A bigger swarm cuts a wider path.', start: [15, 40], parts: [{ gate: ['binary', 'times'] }, { gate: ['binary', 'half'] }, { curve: 'line' }], used: r => r.stages.some(s => s.type === 'curve') && hasGate('binary', 'half')(r) },
  ],
}
const ALL = Object.values(PRACTICE).flat()
export const practiceOf = (id: string) => ALL.find(p => p.id === id)
/** The five steps a step belongs to. */
export const stretchWith = (id: string) => Object.values(PRACTICE).find(ps => ps.some(p => p.id === id))!
/** The first step on the way to a building that hasn't been done, or nothing once all five are. */
export const nextStep = (done: string[], to: PlotId) => PRACTICE[to].find(p => !done.includes(p.id))

/** Two ways up from below zero. Both are written with the count in them, because that is what makes them surprising. */
const makeClimb = (r: Rng, n: number): [Gate, Gate] => {
  const by = (lo: number, hi: number) => Math.ceil(-n * between(r, lo, hi)), k = [by(1.3, 2), by(2.3, 3.2), by(1.2, 1.8), pick(r, [2, 3])]
  const all: Gate[] = [
    { kind: 'add', label: `+ ${k[0]}`, f: x => x + k[0] }, { kind: 'timesAdd', label: `2n + ${k[1]}`, f: x => 2 * x + k[1] },
    { kind: 'addTimes', label: `2(n + ${k[2]})`, f: x => 2 * (x + k[2]) }, { kind: 'times', label: `× ${k[3]}`, f: x => x * k[3] },
  ]
  return shuffle(r, all).slice(0, 2) as [Gate, Gate]
}
const makeStage = (r: Rng, p: Part, reach: number[]): Stage => {
  const n = reach[Math.floor((reach.length - 1) * 0.7)]
  if (p === 'climb') return { type: 'gate', options: makeClimb(r, n) }
  if ('curve' in p) return { type: 'curve', kind: p.curve, seed: Math.floor(r() * 1e9) }
  if ('gate' in p && !p.gate.every(k => NUMBERS.includes(k) || k === 'less')) { // the first kind is what this step is about, so it is always on offer
    const [main, ...others] = p.gate
    return { type: 'gate', options: makePair(r, { gates: [main, pick(r, others)], stones: [], curves: [] }, 0, n, reach[reach.length - 1]) }
  }
  if ('gate' in p) return { type: 'gate', options: makePair(r, { gates: p.gate, stones: [], curves: [] }, 0, n, reach[reach.length - 1]) }
  const out: Barrier[] = []
  for (const kind of p.wall) {
    let s = makeStone(r, kind, n, reach)
    for (let i = 0; i < 30 && out.some(o => barrierLabel(o)[0] === barrierLabel(s)[0]); i++) s = makeStone(r, kind, n, reach)
    out.push(s)
  }
  return { type: 'wall', options: shuffle(r, out) as [Barrier, Barrier, Barrier] }
}
/** Where every route ends, one entry for each, with `share` of each field hit. */
export const endings = (start: number, stages: Stage[], share: number) => stages.reduce<number[]>((ns, s) => ns.flatMap(n => s.type === 'curve' ? [apply(s, 0, n, share)] : s.options.map((_, c) => apply(s, c, n))), [start])
/** The roundest whole number above `lo` and no more than `hi`. */
const roundest = (lo: number, hi: number) => {
  for (const by of [1000, 500, 100, 50, 10, 5, 1]) { const x = Math.floor(hi / by) * by; if (x > lo && x > 0) return x }
  return 0
}
/** A short road that practises one thing. About a third of the routes through it are good enough, so guessing rarely works. */
export const makePractice = (id: string, seed: number): Road => {
  const p = practiceOf(id)!
  for (let i = 0; i < 4000; i++) {
    const r = rng(seed * 7919 + i * 104729), start = p.start[0] + Math.floor(r() * (p.start[1] - p.start[0] + 1)), stages: Stage[] = []
    let reach = [start]
    for (const part of p.parts) {
      const s = makeStage(r, part, reach); stages.push(s)
      reach = [...new Set(reach.flatMap(n => (s.type === 'curve' ? [0] : s.options).map((_, c) => apply(s, c, n))))].sort((a, b) => a - b)
    }
    const curved = stages.some(s => s.type === 'curve'), ends = endings(start, stages, 0.7).sort((a, b) => b - a)
    const pass = ends[Math.floor((ends.length - 1) * 0.3)], below = ends.find(n => n < pass) ?? -Infinity
    // Poor aim has to fail even on the best route, or there is nothing to practise.
    const goal = roundest(Math.max(below, curved ? endings(start, stages, 0.4).reduce((a, b) => Math.max(a, b)) : -Infinity), pass)
    if (!goal || goal > 3000 || ends.filter(n => n >= goal).length > Math.max(1, ends.length * 0.45)) continue
    // This check is quick, and searching for the best route is slow, so it goes first.
    if (p.ahead && greedy({ start, stages }, 1) >= goal) continue
    const best = solve(start, stages), road: Road = { seed, kit: BASE, start, stages, monolith: goal, best, bestCount: tidy(best[best.length - 1].after), practice: id }
    if (p.needs && !p.needs(road)) continue
    return road
  }
  throw new Error(`No road for ${id}`)
}
export type Verdict = { ok: boolean; title: string; rows: { text: string; right: boolean; mine: boolean }[]; note?: string }
/** Says whether a choice was the right one: the one that can still lead to the biggest count at the end. Options that end level are both right. */
export const judge = (road: Road, at: number, n: number, choice: number): Verdict => {
  const s = road.stages[at] as Exclude<Stage, { type: 'curve' }>, rest = road.stages.slice(at + 1)
  const outs = s.options.map((_, c) => apply(s, c, n)), ends = outs.map(x => solve(x, rest).at(-1)?.after ?? x), top = Math.max(...ends)
  const rows = outs.map((_, c) => ({ text: s.type === 'gate' ? gateSum(s.options[c], n) : barrierSum(s.options[c], n), right: ends[c] === top, mine: c === choice }))
  const ok = rows[choice].right, later = outs[ends.indexOf(top)] < Math.max(...outs)
  return { ok, title: ok ? 'Right' : 'Not the best one', rows, note: later ? 'The smaller number wins here, because of what comes next.' : undefined }
}
/** A full road on the way to a building. Of a few drawn, it takes the one that calls for the most of what the five steps practise. */
export const fullRoad = (to: PlotId, seed: () => number, kit: Kit, last?: Road): Road => {
  const score = (r: Road) => PRACTICE[to].filter(p => p.used(r, kit)).length
  let best = freshRoad(seed, kit, last), top = score(best)
  for (let i = 0; i < 11 && top < PRACTICE[to].length; i++) { const r = freshRoad(seed, kit, last), n = score(r); if (n > top) { best = r; top = n } }
  return best
}
