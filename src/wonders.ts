import type { WonderId } from './town'
/** Written in advance. Each one was checked against the page linked beside it. The first option is the right one; the game shuffles them. */
export type Fact = { ask: string; options: [string, string, string, string]; why: string; page: string }
export const sourceOf = (f: Fact) => `https://en.wikipedia.org/wiki/${f.page}`
export const FACTS: Record<WonderId, Fact[]> = {
  library: [
    { ask: 'The word "algorithm" comes from what?', options: ["A scholar's name", 'A Greek word for number', 'A city in Persia', 'A kind of abacus'], why: 'It comes from the Latin form of al-Khwarizmi, whose books taught Europe to calculate with the Hindu-Arabic numerals.', page: 'Al-Khwarizmi' },
    { ask: 'Around 820, al-Khwarizmi headed the library of the House of Wisdom. In which city?', options: ['Baghdad', 'Cairo', 'Athens', 'Samarkand'], why: 'The House of Wisdom in Baghdad gathered and translated scientific works from many languages.', page: 'Al-Khwarizmi' },
    { ask: 'How did Eratosthenes, a librarian in Alexandria, measure the size of the Earth?', options: ['From the angles of shadows', 'By sailing around it', 'By timing an eclipse', 'By weighing its rocks'], why: 'He compared the angle of the midday sun in two cities a known distance apart, then scaled that angle up to a full circle.', page: 'Eratosthenes' },
    { ask: 'A text by Brahmagupta from 628 CE is the earliest known to treat what as a number in its own right?', options: ['Zero', 'Pi', 'Infinity', 'One half'], why: 'His Brāhmasphuṭasiddhānta gives rules for calculating with zero, not only for using it as a placeholder.', page: 'Brahmagupta' },
    { ask: 'The Rosetta Stone carries one decree in hieroglyphs, Demotic and which other script?', options: ['Ancient Greek', 'Latin', 'Phoenician', 'Aramaic'], why: 'Scholars could already read Ancient Greek, and that helped them work out the hieroglyphs.', page: 'Rosetta_Stone' },
    { ask: 'Around 1040, Bi Sheng made the first known movable type. What was it made of?', options: ['Fired clay', 'Bronze', 'Ivory', 'Glass'], why: 'He shaped each character in clay and baked it hard, about 400 years before Gutenberg.', page: 'Bi_Sheng' },
  ],
  garden: [
    { ask: 'Neighbouring florets in a sunflower head are turned by about which angle?', options: ['137.5°', '90°', '120°', '180°'], why: 'This is the golden angle. It never lines up with itself, so the florets pack without gaps. Your swarm is packed the same way.', page: 'Golden_angle' },
    { ask: 'In photosynthesis, plants take in carbon dioxide. Which gas do they let out?', options: ['Oxygen', 'Nitrogen', 'Hydrogen', 'Methane'], why: 'Plants use light to build sugars from carbon dioxide and water, and oxygen is left over.', page: 'Photosynthesis' },
    { ask: 'Which plant did Gregor Mendel grow to work out how traits are inherited?', options: ['Peas', 'Roses', 'Wheat', 'Tulips'], why: 'He crossed thousands of pea plants and counted the results, and simple ratios appeared.', page: 'Gregor_Mendel' },
    { ask: 'Why do leaves look green?', options: ['Chlorophyll reflects green light', 'Chlorophyll glows green', 'Water in leaves is green', 'They absorb only green light'], why: 'Chlorophyll absorbs mostly blue and red light. More of the green comes back to your eyes.', page: 'Chlorophyll' },
    { ask: 'Who set up the two-part names for living things, such as Homo sapiens?', options: ['Carl Linnaeus', 'Charles Darwin', 'Aristotle', 'Marie Curie'], why: 'Linnaeus gave each species a genus name and a second name, and we still use the system.', page: 'Carl_Linnaeus' },
    { ask: 'What are the tiny pores in a leaf, where water vapour leaves, called?', options: ['Stomata', 'Petals', 'Stamens', 'Roots'], why: 'Stomata open and close. They let carbon dioxide in, and water escapes through them.', page: 'Transpiration' },
  ],
  stepwell: [
    { ask: "What is a stepwell's staircase for?", options: ['Reaching water as its level changes', 'Watching sports', 'Drying grain', 'Guarding a palace'], why: 'The steps lead down to the groundwater, so people could still reach it when the level fell in dry months.', page: 'Stepwell' },
    { ask: 'Rani ki Vav, in Gujarat, was designed as an upside-down what?', options: ['Temple', 'Ship', 'Mountain', 'Crown'], why: 'It is built like an inverted temple, going down through levels of sculpture towards the water.', page: 'Rani_ki_Vav' },
    { ask: 'Chand Baori in Rajasthan has about how many steps?', options: ['3,500', '350', '35,000', '1,000'], why: 'Its 3,500 narrow steps form a repeating pattern of triangles across 13 storeys.', page: 'Chand_Baori' },
    { ask: 'The Konark Sun Temple is shaped like a giant what?', options: ['Chariot', 'Lotus', 'Elephant', 'Boat'], why: 'It is the chariot of the sun god Surya, with 24 carved stone wheels.', page: 'Konark_Sun_Temple' },
    { ask: 'Angkor Wat, in Cambodia, was first dedicated to which god?', options: ['Vishnu', 'Zeus', 'Ra', 'Ganesha'], why: 'King Suryavarman II built it for Vishnu. It later became a Buddhist temple.', page: 'Angkor_Wat' },
    { ask: 'The Alhambra, known for its geometric tile mosaics, is in which country?', options: ['Spain', 'Morocco', 'Turkey', 'Iran'], why: 'It stands in Granada. Its walls are covered in repeating patterns of tile and stucco.', page: 'Alhambra' },
  ],
  planetarium: [
    { ask: 'What shape is the orbit of a planet?', options: ['An ellipse', 'A perfect circle', 'A spiral', 'A figure of eight'], why: "Kepler's first law says that planets move in ellipses, with the Sun at one focus.", page: 'Kepler%27s_laws_of_planetary_motion' },
    { ask: 'Aryabhata explained that the stars seem to cross the sky because of what?', options: ["The Earth's rotation", 'The wind', "The Moon's pull", 'The stars circling us'], why: 'He compared it to someone in a moving boat who sees the still riverbank slide backwards.', page: 'Aryabhata' },
    { ask: 'Henrietta Leavitt found a pattern in pulsing stars. What did it let astronomers measure?', options: ['Distances in space', 'The age of the Moon', 'The weight of light', 'The tides'], why: 'The slower a Cepheid star pulses, the brighter it really is. Comparing that with how bright it looks gives its distance.', page: 'Henrietta_Swan_Leavitt' },
    { ask: 'The Jantar Mantar in Jaipur has the world\'s largest stone what?', options: ['Sundial', 'Telescope', 'Globe', 'Calendar wheel'], why: 'Sawai Jai Singh had it built. Its shadow can be read to within a few seconds.', page: 'Jantar_Mantar,_Jaipur' },
    { ask: "About how often does Halley's Comet return?", options: ['Every 76 years', 'Every 7 years', 'Every 300 years', 'Every 1,000 years'], why: 'It comes back every 74 to 80 years or so. It is next expected in 2061.', page: 'Halley%27s_Comet' },
    { ask: 'About how long does sunlight take to reach the Earth?', options: ['8 minutes', '8 seconds', '8 hours', '8 days'], why: 'Light is fast, but the Sun is about 150 million kilometres away. The trip takes about 8.3 minutes.', page: 'Sunlight' },
  ],
}
