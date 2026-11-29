import { type VisualAssetManifest } from './manifestSchema';
import { type PracticeQuestion } from '@/components/visual/VisualQuizCard';

export interface VisualLessonPublishedPayload {
  lessonId: string;
  title: string;
  slug: string;
  subject: string;
  chapter: string;
  topic: string;
  publicationId: string;
  revisionNumber: number;
  status: 'PUBLISHED';
  publishedAt: string;
  objectives: string[];
  manifest: VisualAssetManifest;
  practiceQuestions: PracticeQuestion[];
}

export const HUMAN_HEART_PUBLISHED_LESSON: VisualLessonPublishedPayload = {
  lessonId: 'les_human_heart',
  title: 'Human Heart: Chamber Anatomy, Valve Mechanics & Cardiac Cycle',
  slug: 'human-heart',
  subject: 'Biology — Zoology',
  chapter: 'Human Physiology',
  topic: 'Circulatory System & Cardiac Dynamics',
  publicationId: 'pub_heart_2082_v1',
  revisionNumber: 1,
  status: 'PUBLISHED',
  publishedAt: '2026-11-23T12:00:00Z',
  objectives: [
    'Identify the 4 chambers (Right Atrium, Right Ventricle, Left Atrium, Left Ventricle) and great vessels',
    'Trace deoxygenated venous return through pulmonary circulation and systemic ejection into the aorta',
    'Correlate atrioventricular (tricuspid, bicuspid) and semilunar (aortic, pulmonary) valve states across systole and diastole',
    'Identify the anatomical landmarks of the cardiac pacemaker and conduction pathways',
  ],
  manifest: {
    schemaVersion: '1.0',
    assetId: 'ast_heart_visual',
    assetVersionId: 'ast_ver_heart_01',
    kind: 'SIMULATION',
    title: 'Human Heart Anatomy & Hemodynamics Explorer',
    sourceUrl: '/art/heart.png',
    fallbackUrl: '/art/heart.png',
    thumbnailUrl: '/art/heart-thumb.png',
    checksumSha256: '4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a',
    model: {
      format: 'glb',
      initialCamera: { position: [0, 0, 4], target: [0, 0, 0] },
      layers: ['myocardium', 'atria', 'ventricles', 'valves', 'great_vessels'],
      animations: ['cardiac_cycle_loop'],
      explodedViewAvailable: true,
      clippingAvailable: true,
    },
    simulation: {
      engine: 'cardiac_cycle',
      playbackModes: ['forward', 'loop'],
      defaultSpeed: 1,
      steps: [
        {
          label: 'Joint Diastole (Passive Ventricular Filling)',
          note: 'Atria and ventricles are relaxed. Deoxygenated and oxygenated blood enter atria and passively flow through open AV valves (70% filling).',
          drift: 'along',
        },
        {
          label: 'Atrial Systole',
          note: 'SA node depolarizes, atria contract, pumping the remaining 30% of blood into ventricles.',
          drift: 'pulse',
        },
        {
          label: 'Isovolumetric Ventricular Contraction',
          note: 'Ventricles contract, pressure rises, AV valves snap shut producing the FIRST heart sound (LUB / S1). All valves temporarily closed.',
          drift: 'pulse',
        },
        {
          label: 'Ventricular Ejection',
          note: 'Ventricular pressure exceeds aortic/pulmonary trunk pressure. Semilunar valves open; blood surges into pulmonary artery and aorta.',
          drift: 'circulation',
        },
        {
          label: 'Isovolumetric Ventricular Relaxation',
          note: 'Ventricles relax, arterial pressure closes semilunar valves producing the SECOND heart sound (DUB / S2).',
          drift: 'along',
        },
      ],
    },
    hotspots: [
      {
        id: 'hp_ra',
        label: 'Right Atrium (RA)',
        explanation: 'Receives deoxygenated venous return from SVC, IVC, and coronary sinus. Houses the Sinoatrial (SA) Node in its anterolateral wall.',
        position: [0.35, 0.25, 0.1],
      },
      {
        id: 'hp_rv',
        label: 'Right Ventricle (RV)',
        explanation: 'Crescent-shaped chamber with moderately thick muscular wall. Ejects deoxygenated blood through the pulmonary valve into the pulmonary trunk.',
        position: [0.2, -0.2, 0.15],
      },
      {
        id: 'hp_la',
        label: 'Left Atrium (LA)',
        explanation: 'Smooth-walled posterior cardiac chamber receiving oxygenated blood directly from four pulmonary veins (two right, two left).',
        position: [-0.3, 0.25, 0.05],
      },
      {
        id: 'hp_lv',
        label: 'Left Ventricle (LV)',
        explanation: 'Conical chamber with 3x thicker myocardium than the RV. Generates systemic systolic pressure (approx 120 mmHg) to pump blood through the aorta.',
        position: [-0.25, -0.3, 0.2],
      },
      {
        id: 'hp_aorta',
        label: 'Aorta (Ascending & Arch)',
        explanation: 'Largest systemic artery in the human body. Arises from the LV, gives off coronary arteries at its base, and distributes blood to systemic circulation.',
        position: [-0.05, 0.45, 0.1],
      },
      {
        id: 'hp_valves',
        label: 'Atrioventricular Valves (Tricuspid & Bicuspid/Mitral)',
        explanation: 'Tricuspid on right (3 cusps), Bicuspid/Mitral on left (2 cusps). Anchored by fibrous chordae tendineae to papillary muscles to prevent valve eversion during systole.',
        position: [0.0, -0.05, 0.1],
      },
    ],
    accessibility: {
      description: 'Detailed anatomical depiction of the human heart showing internal chambers, valve dynamics, and the directional flow of systemic and pulmonary blood.',
      reducedMotionSupported: true,
      screenReaderKeyPoints: [
        'Heart has four muscular chambers: two superior atria and two inferior ventricles',
        'Right side handles deoxygenated blood; Left side handles oxygenated blood',
        'First heart sound (LUB) is caused by closure of AV valves; Second heart sound (DUB) by closure of semilunar valves',
      ],
    },
    tags: ['circulatory_system', 'cardiology', 'human_physiology', 'cee_biology'],
  },
  practiceQuestions: [
    {
      id: 'q_heart_01',
      prompt: 'During ventricular systole in a healthy human heart, which of the following valve states is observed?',
      choices: [
        { id: 'a', text: 'Atrioventricular valves closed, semilunar valves open' },
        { id: 'b', text: 'Atrioventricular valves open, semilunar valves closed' },
        { id: 'c', text: 'Both atrioventricular and semilunar valves remain open' },
        { id: 'd', text: 'Both atrioventricular and semilunar valves remain closed throughout' },
      ],
      correctAnswer: 'a',
      explanation: 'During the ejection phase of ventricular systole, high intraventricular pressure forces the semilunar valves (aortic and pulmonary) open, while the atrioventricular valves (tricuspid and mitral) remain firmly closed to prevent backflow into the atria.',
      linkedHotspotId: 'hp_valves',
    },
    {
      id: 'q_heart_02',
      prompt: 'Which chamber of the human heart has the thickest muscular wall and why?',
      choices: [
        { id: 'a', text: 'Left Ventricle, because it must generate high pressure to pump blood throughout the systemic circulation' },
        { id: 'b', text: 'Right Ventricle, because it must overcome high resistance in the pulmonary capillary bed' },
        { id: 'c', text: 'Left Atrium, because it receives blood from four separate pulmonary veins' },
        { id: 'd', text: 'Right Atrium, because it receives systemic venous return from both venae cavae' },
      ],
      correctAnswer: 'a',
      explanation: 'The myocardium of the Left Ventricle is approximately 3 times thicker than that of the Right Ventricle because it must pump blood against systemic peripheral vascular resistance (mean arterial pressure ~93 mmHg vs pulmonary pressure ~15 mmHg).',
      linkedHotspotId: 'hp_lv',
    },
    {
      id: 'q_heart_03',
      prompt: 'The primary pacemaker of the human heart (Sinoatrial node) is anatomically located in the wall of which structure?',
      choices: [
        { id: 'a', text: 'Right Atrium, near the opening of the superior vena cava' },
        { id: 'b', text: 'Left Ventricle, near the interventricular septum' },
        { id: 'c', text: 'Interatrial septum, near the coronary sinus orifice' },
        { id: 'd', text: 'Left Atrium, between the pulmonary veins' },
      ],
      correctAnswer: 'a',
      explanation: 'The SA node (pacemaker) is situated in the upper posterolateral wall of the right atrium, immediately adjacent to the entrance of the superior vena cava.',
      linkedHotspotId: 'hp_ra',
    },
  ],
};

export const NEPHRON_PUBLISHED_LESSON: VisualLessonPublishedPayload = {
  lessonId: 'les_nephron',
  title: 'Nephron Ultrastructure, Ultrafiltration & Countercurrent Multiplication',
  slug: 'nephron',
  subject: 'Biology — Zoology',
  chapter: 'Human Physiology',
  topic: 'Excretory System & Nephron Ultrastructure',
  publicationId: 'pub_nephron_2082_v1',
  revisionNumber: 1,
  status: 'PUBLISHED',
  publishedAt: '2026-11-23T12:00:00Z',
  objectives: [
    'Identify the anatomical zones of the nephron (Malpighian body, PCT, Henle loop, DCT, Collecting duct)',
    'Explain the biophysics of glomerular ultrafiltration (Net Filtration Pressure ~10 mmHg)',
    'Trace obligatory reabsorption in the PCT (100% glucose & amino acids, 70% electrolytes and water)',
    'Understand the countercurrent multiplier mechanism in the medullary interstitium',
    'Explain facultative water reabsorption mediated by ADH (Vasopressin) in the collecting duct',
  ],
  manifest: {
    schemaVersion: '1.0',
    assetId: 'ast_nephron_visual',
    assetVersionId: 'ast_ver_nephron_01',
    kind: 'SIMULATION',
    title: 'Nephron Filtration & Osmoregulation Explorer',
    sourceUrl: '/art/nephron.png',
    fallbackUrl: '/art/nephron.png',
    thumbnailUrl: '/art/nephron.png',
    checksumSha256: '222233334444555566667777888899990000aaaabbbbccccddddeeeeffff1111',
    simulation: {
      engine: 'nephron_flow',
      playbackModes: ['forward', 'loop'],
      defaultSpeed: 1,
      steps: [
        {
          label: 'Glomerular Ultrafiltration',
          note: 'High hydrostatic pressure in glomerulus (~60 mmHg) forces plasma fluid through podocyte slit pores into Bowman capsule, creating protein-free filtrate.',
          drift: 'filtration',
        },
        {
          label: 'PCT Obligatory Reabsorption',
          note: 'Simple cuboidal brush-border epithelium reabsorbs 100% of glucose & amino acids, 65-70% of Na+ and water back into peritubular capillaries.',
          drift: 'along',
        },
        {
          label: 'Loop of Henle Countercurrent Multiplication',
          note: 'Descending limb is permeable to water but impermeable to solutes; ascending thick limb actively pumps NaCl into the medullary interstitium.',
          drift: 'down',
        },
        {
          label: 'Collecting Duct & ADH Water Sparing',
          note: 'Under ADH stimulation, aquaporin-2 channels open in the collecting duct, allowing concentrated hypertonic urine (up to 1200 mOsm/L) to form.',
          drift: 'circulation',
        },
      ],
    },
    hotspots: [
      { id: 'hp_glomerulus', label: 'Glomerular Capillary Tuft', explanation: 'High-pressure capillary bed supplied by afferent and drained by narrower efferent arteriole.' },
      { id: 'hp_bowman', label: 'Bowman Capsule & Podocytes', explanation: 'Double-walled epithelial cup containing specialized podocytes with interdigitating filtration slit diaphragms.' },
      { id: 'hp_pct', label: 'Proximal Convoluted Tubule (PCT)', explanation: 'Major site of selective reabsorption with extensive microvilli brush border and rich mitochondria.' },
      { id: 'hp_henle', label: 'Loop of Henle (Hairpin Loop)', explanation: 'Generates an osmolarity gradient from 300 mOsm/L in cortex to 1200 mOsm/L in deep renal medulla.' },
      { id: 'hp_dct', label: 'Distal Convoluted Tubule (DCT)', explanation: 'Site of aldosterone-mediated Na+ reabsorption and K+/H+ secretion for acid-base homeostasis.' },
      { id: 'hp_collecting', label: 'Collecting Duct', explanation: 'Permeable to water under ADH regulation, determines final specific gravity and concentration of urine.' },
    ],
    accessibility: {
      description: 'Anatomical diagram of a single nephron illustrating renal corpuscle, tubular segments, and countercurrent fluid exchange.',
      reducedMotionSupported: true,
      screenReaderKeyPoints: [
        'Glomerulus filters 180 liters of fluid daily, but 99% is reabsorbed',
        'PCT reabsorbs all filtered glucose via sodium-glucose cotransporters (SGLT2)',
        'Ascending limb of Henle is impermeable to water',
        'ADH inserts aquaporin-2 channels into collecting duct apical membranes',
      ],
    },
    tags: ['renal_physiology', 'nephrology', 'human_physiology', 'cee_biology'],
  },
  practiceQuestions: [
    {
      id: 'q_nephron_01',
      prompt: 'Under normal physiological conditions, which segment of the nephron reabsorbs 100% of the filtered glucose and amino acids?',
      choices: [
        { id: 'a', text: 'Proximal Convoluted Tubule (PCT)' },
        { id: 'b', text: 'Ascending thick limb of Henle' },
        { id: 'c', text: 'Distal Convoluted Tubule (DCT)' },
        { id: 'd', text: 'Cortical Collecting Duct' },
      ],
      correctAnswer: 'a',
      explanation: 'The Proximal Convoluted Tubule (PCT) has extensive brush-border microvilli and active sodium-glucose cotransporters (SGLT2/SGLT1) that reabsorb virtually 100% of filtered glucose and amino acids from the tubular lumen.',
      linkedHotspotId: 'hp_pct',
    },
    {
      id: 'q_nephron_02',
      prompt: 'The descending thin limb of the Loop of Henle is functionally characterized by which permeability property?',
      choices: [
        { id: 'a', text: 'Permeable to water, but nearly impermeable to electrolytes (NaCl)' },
        { id: 'b', text: 'Impermeable to water, but actively transports NaCl' },
        { id: 'c', text: 'Impermeable to both water and electrolytes' },
        { id: 'd', text: 'Freely permeable to proteins and glucose' },
      ],
      correctAnswer: 'a',
      explanation: 'The descending thin limb of Henle possesses aquaporin-1 channels making it highly permeable to water, while being relatively impermeable to NaCl and urea. Water exits into the hypertonic medullary interstitium, concentrating tubular fluid.',
      linkedHotspotId: 'hp_henle',
    },
    {
      id: 'q_nephron_03',
      prompt: 'Antidiuretic Hormone (ADH / Vasopressin) concentrates urine by stimulating the insertion of which water channels in the collecting duct?',
      choices: [
        { id: 'a', text: 'Aquaporin-2 channels in the apical plasma membrane' },
        { id: 'b', text: 'Aquaporin-1 channels in the basolateral membrane' },
        { id: 'c', text: 'Sodium-potassium-2chloride (NKCC2) cotransporters' },
        { id: 'd', text: 'Epithelial sodium channels (ENaC) exclusively' },
      ],
      correctAnswer: 'a',
      explanation: 'ADH binds to basolateral V2 receptors on principal cells of the collecting duct, activating intracellular cAMP and causing exocytic insertion of aquaporin-2 (AQP2) water channels into the apical luminal membrane.',
      linkedHotspotId: 'hp_collecting',
    },
  ],
};

export const GAS_EXCHANGE_PUBLISHED_LESSON: VisualLessonPublishedPayload = {
  lessonId: 'les_gas_exchange',
  title: 'Alveolar Gas Exchange & Respiratory Membrane Diffusion',
  slug: 'gas-exchange',
  subject: 'Biology — Zoology',
  chapter: 'Human Physiology',
  topic: 'Respiratory System & Alveolar Gas Exchange',
  publicationId: 'pub_gas_exchange_2082_v1',
  revisionNumber: 1,
  status: 'PUBLISHED',
  publishedAt: '2026-11-23T12:00:00Z',
  objectives: [
    'Identify the 3 layers of the respiratory diffusion barrier (alveolar epithelium, basement membrane, capillary endothelium)',
    'Quantify the partial pressure gradients driving O2 and CO2 diffusion (Fick law of diffusion)',
    'Understand why CO2 diffuses rapidly despite a much smaller partial pressure difference (solubility factor)',
    'Explain the role of pulmonary surfactant secreted by Type II pneumocytes',
  ],
  manifest: {
    schemaVersion: '1.0',
    assetId: 'ast_gas_exchange_visual',
    assetVersionId: 'ast_ver_alveoli_01',
    kind: 'SIMULATION',
    title: 'Alveolar Gas Diffusion & Hemoglobin Oxygenation Explorer',
    sourceUrl: '/art/alveoli.png',
    fallbackUrl: '/art/alveoli.png',
    thumbnailUrl: '/art/alveoli.png',
    checksumSha256: '33334444555566667777888899990000aaaabbbbccccddddeeeeffff11112222',
    simulation: {
      engine: 'stage_drift',
      playbackModes: ['forward', 'loop'],
      defaultSpeed: 1,
      steps: [
        {
          label: 'Alveolar Inhalation & Oxygen Gradient',
          note: 'Fresh atmospheric air arrives in alveolus with pO2 = 104 mmHg. Pulmonary capillary blood arrives deoxygenated with pO2 = 40 mmHg.',
          drift: 'to-blood',
        },
        {
          label: 'Oxygen Crosses Respiratory Barrier',
          note: 'O2 rapidly diffuses across the ultra-thin 0.2-0.5 micrometer respiratory membrane into blood plasma and binds to hemoglobin within erythrocytes.',
          drift: 'to-blood',
        },
        {
          label: 'Carbon Dioxide Diffusion & Exhalation',
          note: 'Venous blood pCO2 = 45 mmHg diffuses down its gradient into alveolar air pCO2 = 40 mmHg to be expired during exhalation.',
          drift: 'to-air',
        },
      ],
    },
    hotspots: [
      { id: 'hp_alveolus', label: 'Alveolar Air Space', explanation: 'Air sac containing inspired air with pO2 = 104 mmHg and pCO2 = 40 mmHg.' },
      { id: 'hp_pneumo1', label: 'Type I Alveolar Epithelium', explanation: 'Extremely thin squamous epithelial cells covering 95% of alveolar surface area optimized for gas diffusion.' },
      { id: 'hp_membrane', label: 'Fused Basement Membrane', explanation: 'Ultra-thin extracellular matrix layer (~0.2-0.5 um) separating alveolar and capillary boundaries.' },
      { id: 'hp_capillary', label: 'Pulmonary Capillary Endothelium', explanation: 'Continuous capillary wall through which erythrocytes transit in single-file (~0.75 seconds transit time).' },
      { id: 'hp_rbc', label: 'Erythrocyte & Oxyhemoglobin', explanation: 'Red blood cell containing hemoglobin tetramers; converts deoxygenated Hb into bright red oxyhemoglobin (HbO2).' },
    ],
    accessibility: {
      description: 'Microscopic cross-section of the human respiratory membrane showing alveolar air space, endothelial capillary boundary, and gas diffusion.',
      reducedMotionSupported: true,
      screenReaderKeyPoints: [
        'Respiratory membrane thickness is approximately 0.2 to 0.5 micrometers',
        'pO2 in alveoli is 104 mmHg; pO2 in deoxygenated pulmonary capillary is 40 mmHg',
        'pCO2 in capillary blood is 45 mmHg; in alveolar air it is 40 mmHg',
        'CO2 solubility is 20-25 times higher than O2, allowing rapid equilibrium',
      ],
    },
    tags: ['respiratory_physiology', 'pulmonology', 'gas_exchange', 'cee_biology'],
  },
  practiceQuestions: [
    {
      id: 'q_gas_01',
      prompt: 'Despite a partial pressure gradient of only 5 mmHg (45 mmHg vs 40 mmHg), carbon dioxide diffuses almost as rapidly as oxygen across the respiratory membrane because:',
      choices: [
        { id: 'a', text: 'CO2 has approximately 20 to 24 times greater solubility in body fluids compared to O2' },
        { id: 'b', text: 'CO2 molecules are actively transported by carrier proteins in pneumocytes' },
        { id: 'c', text: 'The respiratory membrane is twice as thick for oxygen than for carbon dioxide' },
        { id: 'd', text: 'Hemoglobin has a higher affinity for CO2 than for O2 at pulmonary temperatures' },
      ],
      correctAnswer: 'a',
      explanation: 'According to Graham and Fick laws, diffusion rate is directly proportional to gas solubility and inversely proportional to the square root of molecular weight. Carbon dioxide is 20-24 times more soluble in aqueous membrane fluids than oxygen, compensating for the smaller partial pressure difference.',
      linkedHotspotId: 'hp_membrane',
    },
    {
      id: 'q_gas_02',
      prompt: 'Type II pneumocytes (great alveolar cells) synthesize and secrete which critical substance that prevents alveolar collapse at low lung volumes?',
      choices: [
        { id: 'a', text: 'Pulmonary Surfactant (Dipalmitoylphosphatidylcholine)' },
        { id: 'b', text: 'Carbonic Anhydrase enzyme' },
        { id: 'c', text: 'Mucus glycoprotein' },
        { id: 'd', text: 'Angiotensin-Converting Enzyme (ACE) exclusively' },
      ],
      correctAnswer: 'a',
      explanation: 'Type II pneumocytes synthesize pulmonary surfactant, a phospholipid-protein complex (predominantly DPPC) stored in lamellar bodies. It reduces alveolar surface tension at the air-water interface, preventing atelectasis (alveolar collapse) on expiration.',
      linkedHotspotId: 'hp_alveolus',
    },
  ],
};

export const SYNAPSE_PUBLISHED_LESSON: VisualLessonPublishedPayload = {
  lessonId: 'les_synapse',
  title: 'Across a Synapse: Neurotransmission, Vesicle Exocytosis & Postsynaptic Potentials',
  slug: 'synapse',
  subject: 'Biology — Zoology',
  chapter: 'Human Physiology',
  topic: 'Nervous System & Synaptic Transmission',
  publicationId: 'pub_synapse_2082_v1',
  revisionNumber: 1,
  status: 'PUBLISHED',
  publishedAt: '2026-11-25T12:00:00Z',
  objectives: [
    'Explain the role of voltage-gated Ca2+ channels in triggering neurotransmitter vesicle fusion',
    'Trace acetylcholine (ACh) release into the 20nm synaptic cleft and binding to nicotinic receptors',
    'Differentiate Excitatory Postsynaptic Potentials (EPSP, Na+ influx) from Inhibitory Postsynaptic Potentials (IPSP, Cl- influx / K+ efflux)',
    'Describe the termination of transmission by Acetylcholinesterase (AChE) and choline reuptake',
  ],
  manifest: {
    schemaVersion: '1.0',
    assetId: 'ast_synapse_visual',
    assetVersionId: 'ast_ver_synapse_01',
    kind: 'SIMULATION',
    title: 'Synaptic Transmission & Neurotransmitter Dynamics',
    sourceUrl: '/art/synapse.png',
    fallbackUrl: '/art/synapse.png',
    thumbnailUrl: '/art/synapse.png',
    checksumSha256: '4444555566667777888899990000aaaabbbbccccddddeeeeffff111122223333',
    simulation: {
      engine: 'stage_drift',
      playbackModes: ['forward', 'loop'],
      defaultSpeed: 1,
      steps: [
        {
          label: 'Action Potential & Calcium Influx',
          note: 'Terminal depolarization opens voltage-gated Ca2+ channels. Rapid Ca2+ influx down its steep electrochemical gradient triggers synaptotagmin activation.',
          drift: 'pulse',
        },
        {
          label: 'SNARE Complex & Exocytosis',
          note: 'Synaptic vesicles fuse with the presynaptic active zone via SNARE proteins (syntaxin, SNAP-25, synaptobrevin), releasing acetylcholine (ACh) into the cleft.',
          drift: 'to-blood',
        },
        {
          label: 'Postsynaptic Receptor Activation',
          note: 'ACh binds to ligand-gated ionotropic nicotinic receptors, opening non-selective cation channels. Na+ influx produces depolarizing EPSP.',
          drift: 'along',
        },
        {
          label: 'AChE Enzymatic Hydrolysis',
          note: 'Acetylcholinesterase in the synaptic cleft rapidly cleaves ACh into acetate and choline in < 1 millisecond, terminating the signal.',
          drift: 'along',
        },
      ],
    },
    hotspots: [
      { id: 'hp_presynaptic', label: 'Presynaptic Axon Terminal', explanation: 'Membrane-bound terminal bouton containing mitochondria, synaptic vesicles, and voltage-gated Ca2+ channels.' },
      { id: 'hp_vesicles', label: 'Synaptic Vesicles (ACh)', explanation: 'Clear spherical 40nm vesicles packaged with neurotransmitter by vesicular acetylcholine transporter (VAChT).' },
      { id: 'hp_cleft', label: 'Synaptic Cleft (20 nm)', explanation: 'Narrow extracellular space separating pre- and post-synaptic membranes where diffusion takes approximately 0.5 milliseconds (synaptic delay).' },
      { id: 'hp_post_receptors', label: 'Postsynaptic Ligand-Gated Receptors', explanation: 'Pentameric ion channels on dendrite or soma that open upon binding 2 acetylcholine molecules.' },
      { id: 'hp_ache', label: 'Acetylcholinesterase (AChE)', explanation: 'Membrane-anchored enzyme with one of the fastest catalytic turnover rates in human physiology (~25,000 molecules/second).' },
    ],
    accessibility: {
      description: 'Ultrastructural diagram of a chemical synapse showing presynaptic terminal, synaptic vesicles, cleft, and postsynaptic ionotropic receptors.',
      reducedMotionSupported: true,
      screenReaderKeyPoints: [
        'Calcium influx through voltage-gated channels is the absolute essential trigger for exocytosis',
        'Synaptic delay (~0.5 ms) is caused by vesicle fusion, neurotransmitter diffusion, and receptor activation',
        'Acetylcholinesterase terminates acetylcholine action, preventing continuous depolarization',
      ],
    },
    tags: ['neurotransmission', 'synapse', 'action_potential', 'cee_biology'],
  },
  practiceQuestions: [
    {
      id: 'q_syn_01',
      prompt: 'During chemical synaptic transmission, what is the immediate obligate trigger that causes synaptic vesicles to fuse with the presynaptic active zone?',
      choices: [
        { id: 'a', text: 'Influx of extracellular Ca2+ through voltage-gated channels' },
        { id: 'b', text: 'Efflux of K+ ions through leak channels' },
        { id: 'c', text: 'Active reuptake of choline by presynaptic symporters' },
        { id: 'd', text: 'Hydrolysis of ATP by the Na+/K+ ATPase' },
      ],
      correctAnswer: 'a',
      explanation: 'Depolarization of the presynaptic terminal opens voltage-gated Ca2+ channels. The steep inward concentration gradient drives Ca2+ into the cytoplasm, where it binds to synaptotagmin, triggering SNARE-mediated vesicle fusion and exocytosis.',
      linkedHotspotId: 'hp_presynaptic',
    },
    {
      id: 'q_syn_02',
      prompt: 'Myasthenia Gravis is a clinically significant neuromuscular disease in human physiology caused by:',
      choices: [
        { id: 'a', text: 'Autoimmune destruction of nicotinic acetylcholine receptors on the postsynaptic membrane' },
        { id: 'b', text: 'Inhibition of acetylcholinesterase leading to acetylcholine excess' },
        { id: 'c', text: 'Bacterial botulinum toxin cleaving SNARE proteins' },
        { id: 'd', text: 'Demyelination of central axons in the spinal cord' },
      ],
      correctAnswer: 'a',
      explanation: 'Myasthenia gravis is an autoimmune disorder where circulating antibodies block, alter, or destroy nicotinic acetylcholine receptors at the neuromuscular junction, leading to characteristic progressive muscle weakness and fatigability.',
      linkedHotspotId: 'hp_post_receptors',
    },
  ],
};

export const REFLEX_ARC_PUBLISHED_LESSON: VisualLessonPublishedPayload = {
  lessonId: 'les_reflex_arc',
  title: 'The Reflex Arc: Sensory Afferents, Spinal Gray Matter & Motor Efferents',
  slug: 'reflex-arc',
  subject: 'Biology — Zoology',
  chapter: 'Human Physiology',
  topic: 'Spinal Cord & Reflex Pathways',
  publicationId: 'pub_reflex_2082_v1',
  revisionNumber: 1,
  status: 'PUBLISHED',
  publishedAt: '2026-11-25T12:00:00Z',
  objectives: [
    'Trace the 5 fundamental components of a reflex arc: receptor, sensory neuron, integration center, motor neuron, effector',
    'Compare monosynaptic stretch reflexes (patellar knee-jerk) with polysynaptic withdrawal reflexes',
    'Identify the location of sensory cell bodies in the Dorsal Root Ganglion (DRG)',
    'Explain the principle of reciprocal inhibition in spinal reflex circuits',
  ],
  manifest: {
    schemaVersion: '1.0',
    assetId: 'ast_reflex_visual',
    assetVersionId: 'ast_ver_reflex_01',
    kind: 'SIMULATION',
    title: 'Spinal Reflex Arc & Neuromuscular Integration',
    sourceUrl: '/art/reflex.png',
    fallbackUrl: '/art/reflex.png',
    thumbnailUrl: '/art/reflex.png',
    checksumSha256: '555566667777888899990000aaaabbbbccccddddeeeeffff1111222233334444',
    simulation: {
      engine: 'stage_drift',
      playbackModes: ['forward', 'loop'],
      defaultSpeed: 1,
      steps: [
        {
          label: 'Stimulus & Receptor Depolarization',
          note: 'A tendon tap stretches muscle spindles (proprioceptors) in the quadriceps, generating receptor potentials and firing afferent impulses.',
          drift: 'pulse',
        },
        {
          label: 'Sensory Conduction to Dorsal Horn',
          note: 'Group Ia afferent fibers transmit action potentials along the dorsal root past the Dorsal Root Ganglion into the spinal cord posterior horn.',
          drift: 'along',
        },
        {
          label: 'Central Synapse & Integration',
          note: 'In the monosynaptic pathway, the sensory axon directly synapses on an alpha motor neuron in the anterior (ventral) horn.',
          drift: 'along',
        },
        {
          label: 'Motor Efferent Activation & Jerk',
          note: 'Efferent impulses travel along the ventral root to the motor endplate of the quadriceps, producing rapid muscle contraction (knee extension).',
          drift: 'down',
        },
      ],
    },
    hotspots: [
      { id: 'hp_spindle', label: 'Muscle Spindle Receptor', explanation: 'Specialized intrafusal muscle fibers that detect changes in muscle length and rate of stretch.' },
      { id: 'hp_drg', label: 'Dorsal Root Ganglion (DRG)', explanation: 'Nodule on the posterior root of spinal nerve containing pseudounipolar sensory neuron cell bodies.' },
      { id: 'hp_gray_matter', label: 'Spinal Gray Matter (H-Shaped)', explanation: 'Central butterfly-shaped gray matter containing dorsal sensory horns, intermediate lateral horns, and ventral motor horns.' },
      { id: 'hp_motor_neuron', label: 'Ventral Horn Alpha Motor Neuron', explanation: 'Large multipolar lower motor neuron whose axon exits through the anterior root to innervate extrafusal skeletal fibers.' },
      { id: 'hp_effector', label: 'Effector Skeletal Muscle', explanation: 'Extrafusal muscle fibers that contract upon receiving acetylcholine release from motor axon terminals.' },
    ],
    accessibility: {
      description: 'Cross-section of the human spinal cord demonstrating afferent sensory entry through the dorsal root, central synapsing, and efferent exit via ventral root to muscle.',
      reducedMotionSupported: true,
      screenReaderKeyPoints: [
        'Sensory neuron cell bodies are located outside the spinal cord inside the Dorsal Root Ganglion',
        'Motor neuron cell bodies are located within the ventral (anterior) gray horn of the spinal cord',
        'The knee-jerk reflex is monosynaptic (single central synapse between sensory and motor neurons)',
      ],
    },
    tags: ['reflex_arc', 'spinal_cord', 'neurophysiology', 'cee_biology'],
  },
  practiceQuestions: [
    {
      id: 'q_ref_01',
      prompt: 'The cell bodies of the primary afferent (sensory) neurons of a spinal reflex arc are anatomically located in the:',
      choices: [
        { id: 'a', text: 'Dorsal Root Ganglion (DRG)' },
        { id: 'b', text: 'Ventral gray horn of the spinal cord' },
        { id: 'c', text: 'Sympathetic chain ganglia' },
        { id: 'd', text: 'Posterior gray column of the spinal cord' },
      ],
      correctAnswer: 'a',
      explanation: 'Primary sensory neurons are pseudounipolar cells whose soma (cell bodies) reside in the Dorsal Root Ganglion (DRG) located along the posterior root of each spinal nerve, outside the central nervous system.',
      linkedHotspotId: 'hp_drg',
    },
    {
      id: 'q_ref_02',
      prompt: 'Which of the following reflexes in human clinical neurology is an example of a purely monosynaptic reflex?',
      choices: [
        { id: 'a', text: 'Patellar tendon reflex (Knee-jerk)' },
        { id: 'b', text: 'Flexor withdrawal reflex from a hot painful stimulus' },
        { id: 'c', text: 'Crossed-extensor reflex' },
        { id: 'd', text: 'Corneal blink reflex' },
      ],
      correctAnswer: 'a',
      explanation: 'The patellar tendon reflex (knee-jerk) is a classic monosynaptic stretch reflex. The sensory Ia afferent fiber from the muscle spindle directly synapses onto the alpha motor neuron in the ventral horn without an intervening interneuron.',
      linkedHotspotId: 'hp_gray_matter',
    },
  ],
};

export const NEURON_SIGNALS_PUBLISHED_LESSON: VisualLessonPublishedPayload = {
  lessonId: 'les_neuron',
  title: 'Nerve Action Potential: Depolarization, Saltatory Conduction & Myelin Sheath',
  slug: 'neuron',
  subject: 'Biology — Zoology',
  chapter: 'Human Physiology',
  topic: 'Neurophysiology & Impulse Propagation',
  publicationId: 'pub_neuron_2082_v1',
  revisionNumber: 1,
  status: 'PUBLISHED',
  publishedAt: '2026-11-25T12:00:00Z',
  objectives: [
    'Define the ionic basis of resting membrane potential (-70 mV maintained by Na+/K+ pump and K+ leak)',
    'Describe the phases of the action potential: threshold (-55 mV), rapid depolarization (+30 mV), repolarization, and hyperpolarization',
    'Explain the role of myelin sheaths and Schwann cells in saltatory conduction at Nodes of Ranvier',
    'State the All-or-None Law governing axon action potential initiation',
  ],
  manifest: {
    schemaVersion: '1.0',
    assetId: 'ast_neuron_visual',
    assetVersionId: 'ast_ver_neuron_01',
    kind: 'SIMULATION',
    title: 'Neuron Anatomy & Action Potential Propagation',
    sourceUrl: '/art/neuron.png',
    fallbackUrl: '/art/neuron.png',
    thumbnailUrl: '/art/neuron.png',
    checksumSha256: '66667777888899990000aaaabbbbccccddddeeeeffff11112222333344445555',
    simulation: {
      engine: 'stage_drift',
      playbackModes: ['forward', 'loop'],
      defaultSpeed: 1,
      steps: [
        {
          label: 'Resting State (-70 mV)',
          note: 'Interior of axon is negative relative to exterior. Na+/K+ pump continuously extrudes 3 Na+ for every 2 K+ pumped inside.',
          drift: 'along',
        },
        {
          label: 'Depolarization Phase',
          note: 'Threshold stimulus (-55 mV) triggers voltage-gated Na+ channels at axon hillock. Explosive Na+ influx reverses polarity to +30 mV.',
          drift: 'pulse',
        },
        {
          label: 'Repolarization Phase',
          note: 'Na+ channel inactivation gates close. Voltage-gated K+ channels open slowly; K+ rushes out down its concentration gradient, restoring negative charge.',
          drift: 'along',
        },
        {
          label: 'Saltatory Conduction',
          note: 'In myelinated axons, ionic currents jump between uninsulated Nodes of Ranvier, increasing impulse speed up to 120 m/s.',
          drift: 'circulation',
        },
      ],
    },
    hotspots: [
      { id: 'hp_dendrites', label: 'Dendrites & Soma', explanation: 'Receptive field of neuron covered with synaptic inputs, Nissl granules (rough ER), and large nucleus.' },
      { id: 'hp_hillock', label: 'Axon Hillock (Trigger Zone)', explanation: 'Cone-shaped region with highest density of voltage-gated Na+ channels where action potential threshold is evaluated.' },
      { id: 'hp_myelin', label: 'Myelin Sheath (Schwann Cell)', explanation: 'Lipid-rich insulating wrap formed by Schwann cells in PNS (and Oligodendrocytes in CNS) that reduces membrane capacitance.' },
      { id: 'hp_nodes', label: 'Nodes of Ranvier', explanation: 'Periodic unmyelinated 1 micrometer gaps along axon with concentrated ion channels enabling fast saltatory conduction.' },
      { id: 'hp_terminal', label: 'Axon Terminals (Telodendria)', explanation: 'Distal branched tips of axon terminating in synaptic knobs.' },
    ],
    accessibility: {
      description: 'Multipolar motor neuron diagram illustrating cell body, dendrites, axon hillock, myelinated internodes, Nodes of Ranvier, and terminal boutons.',
      reducedMotionSupported: true,
      screenReaderKeyPoints: [
        'Resting potential is maintained primarily by potassium leak channels and the electrogenic 3Na+/2K+ pump',
        'Action potential propagation along myelinated axons is 50-100 times faster via saltatory conduction',
        'Voltage-gated sodium channels inactivate rapidly, enforcing the absolute refractory period',
      ],
    },
    tags: ['action_potential', 'neuron', 'myelin', 'cee_biology'],
  },
  practiceQuestions: [
    {
      id: 'q_neu_01',
      prompt: 'The electrogenic sodium-potassium pump (Na+/K+ ATPase) maintains resting membrane potential by actively transporting:',
      choices: [
        { id: 'a', text: '3 Na+ ions out of the cell for every 2 K+ ions pumped into the cell' },
        { id: 'b', text: '2 Na+ ions out of the cell for every 3 K+ ions pumped into the cell' },
        { id: 'c', text: '3 Na+ ions into the cell and 3 K+ ions out of the cell equally' },
        { id: 'd', text: '2 Na+ ions and 2 K+ ions outward simultaneously' },
      ],
      correctAnswer: 'a',
      explanation: 'The Na+/K+ ATPase is an electrogenic antiporter that consumes 1 molecule of ATP to export 3 Na+ ions out of the intracellular fluid while importing 2 K+ ions inside, contributing to the negative resting intracellular potential.',
      linkedHotspotId: 'hp_hillock',
    },
    {
      id: 'q_neu_02',
      prompt: 'In the peripheral nervous system (PNS), the myelin sheath insulating axons is produced by which glial cell?',
      choices: [
        { id: 'a', text: 'Schwann cells (Neurolemmocytes)' },
        { id: 'b', text: 'Oligodendrocytes' },
        { id: 'c', text: 'Astrocytes' },
        { id: 'd', text: 'Microglia' },
      ],
      correctAnswer: 'a',
      explanation: 'Schwann cells myelinate axons in the Peripheral Nervous System (PNS), each cell wrapping a single internodal segment. In contrast, Oligodendrocytes produce myelin for multiple axons in the Central Nervous System (CNS).',
      linkedHotspotId: 'hp_myelin',
    },
  ],
};

export const HUMAN_BRAIN_PUBLISHED_LESSON: VisualLessonPublishedPayload = {
  lessonId: 'les_human_brain',
  title: 'The Human Brain: Forebrain, Midbrain, Hindbrain & Ventricular System',
  slug: 'human-brain',
  subject: 'Biology — Zoology',
  chapter: 'Human Physiology',
  topic: 'Central Nervous System Anatomy',
  publicationId: 'pub_brain_2082_v1',
  revisionNumber: 1,
  status: 'PUBLISHED',
  publishedAt: '2026-11-25T12:00:00Z',
  objectives: [
    'Distinguish the 3 anatomical divisions: Prosencephalon (Forebrain), Mesencephalon (Midbrain), and Rhombencephalon (Hindbrain)',
    'Identify the functional roles of the Hypothalamus (thermoregulation, hunger, thirst, pituitary hormone control)',
    'Explain the vital autonomic centers in the Medulla Oblongata (cardiac, vasomotor, respiratory rhythmicity, vomiting)',
    'Describe the cerebellar role in balance, equilibrium, muscle tone, and coordinated voluntary movements',
  ],
  manifest: {
    schemaVersion: '1.0',
    assetId: 'ast_brain_visual',
    assetVersionId: 'ast_ver_brain_01',
    kind: 'SIMULATION',
    title: 'Human Brain Midsagittal Anatomy & Functional Centers',
    sourceUrl: '/art/brain.png',
    fallbackUrl: '/art/brain.png',
    thumbnailUrl: '/art/brain.png',
    checksumSha256: '7777888899990000aaaabbbbccccddddeeeeffff111122223333444455556666',
    simulation: {
      engine: 'stage_drift',
      playbackModes: ['forward', 'loop'],
      defaultSpeed: 1,
      steps: [
        {
          label: 'Cerebral Cortex Specialization',
          note: 'Folded gyri and sulci maximize cortical surface area. Divided into Frontal (motor/executive), Parietal (somatosensory), Occipital (visual), and Temporal (auditory/memory).',
          drift: 'along',
        },
        {
          label: 'Diencephalon Sensory & Homeostatic Core',
          note: 'Thalamus acts as the grand sensory relay station for all senses except olfaction. Hypothalamus regulates temperature, osmolarity, and autonomic output.',
          drift: 'pulse',
        },
        {
          label: 'Brainstem Vital Centers',
          note: 'Midbrain, Pons (pneumotaxic center), and Medulla Oblongata house involuntary reflex centers for respiration, heart rate, and blood pressure.',
          drift: 'along',
        },
        {
          label: 'Cerebellar Motor Tuning',
          note: 'Cerebellum receives proprioceptive input from muscles and vestibular balance signals to coordinate precision, posture, and motor learning (Arbor Vitae).',
          drift: 'circulation',
        },
      ],
    },
    hotspots: [
      { id: 'hp_cerebrum', label: 'Cerebral Cortex (Telencephalon)', explanation: 'Largest part of the brain responsible for voluntary motor control, consciousness, sensory perception, and intellect.' },
      { id: 'hp_callosum', label: 'Corpus Callosum', explanation: 'Thick tract of 200+ million commissural nerve fibers connecting the left and right cerebral hemispheres.' },
      { id: 'hp_thalamus', label: 'Thalamus', explanation: 'Paired ovoid gray matter nuclear mass serving as the gatekeeper and relay station for sensory impulses traveling to the cortex.' },
      { id: 'hp_hypothalamus', label: 'Hypothalamus', explanation: 'Master homeostatic center regulating body temperature (thermostat), hunger, satiety, circadian rhythms, and pituitary endocrine secretion.' },
      { id: 'hp_pons', label: 'Pons Varolii', explanation: 'Bridge between cerebrum, cerebellum, and medulla containing the pneumotaxic respiratory center.' },
      { id: 'hp_medulla', label: 'Medulla Oblongata', explanation: 'Most vital autonomic center controlling cardiac acceleration/inhibition, vasomotor tone, and involuntary vomiting, swallowing, and coughing reflexes.' },
      { id: 'hp_cerebellum', label: 'Cerebellum (Little Brain)', explanation: 'Highly folded structure with tree-like white matter (Arbor Vitae) that coordinates equilibrium, balance, and fine motor precision.' },
    ],
    accessibility: {
      description: 'Midsagittal sectional illustration of the human brain showcasing cerebrum, corpus callosum, thalamus, hypothalamus, brainstem, and cerebellum.',
      reducedMotionSupported: true,
      screenReaderKeyPoints: [
        'Medulla oblongata houses the primary respiratory rhythmicity and cardiac reflex centers',
        'Hypothalamus functions as the primary body thermostat and links nervous system to endocrine system via pituitary',
        'Cerebellar damage results in ataxia, intention tremors, and loss of balance rather than paralysis',
      ],
    },
    tags: ['brain_anatomy', 'neuroanatomy', 'cns', 'cee_biology'],
  },
  practiceQuestions: [
    {
      id: 'q_brn_01',
      prompt: 'Which region of the human brain houses the primary homeostatic center responsible for thermoregulation, hunger, thirst, and neuroendocrine control of the pituitary gland?',
      choices: [
        { id: 'a', text: 'Hypothalamus' },
        { id: 'b', text: 'Thalamus' },
        { id: 'c', text: 'Pons' },
        { id: 'd', text: 'Corpus Callosum' },
      ],
      correctAnswer: 'a',
      explanation: 'The hypothalamus acts as the chief autonomic and homeostatic control center in vertebrates. It monitors blood temperature via central thermoreceptors, regulates water balance via osmoreceptors, and secretes releasing/inhibiting hormones to the anterior pituitary gland.',
      linkedHotspotId: 'hp_hypothalamus',
    },
    {
      id: 'q_brn_02',
      prompt: 'Damage or lesion to the Medulla Oblongata is immediately life-threatening primarily because it contains the reflex centers for:',
      choices: [
        { id: 'a', text: 'Cardiac rhythmicity, vasomotor tone, and involuntary respiration' },
        { id: 'b', text: 'Visual processing and color discrimination' },
        { id: 'c', text: 'Voluntary speech articulation (Broca area)' },
        { id: 'd', text: 'Long-term declarative memory consolidation' },
      ],
      correctAnswer: 'a',
      explanation: 'The medulla oblongata houses vital autonomic reflex centers including the dorsal and ventral respiratory groups (rhythmicity centers), cardiac center (heart rate regulation), and vasomotor center (blood vessel diameter), making trauma to this region rapidly fatal.',
      linkedHotspotId: 'hp_medulla',
    },
    {
      id: 'q_brn_03',
      prompt: 'A person intoxicated by acute alcohol consumption stumbles with an unsteady gait, slurred speech, and loss of motor coordination (ataxia). This is primarily due to temporary impairment of which brain structure?',
      choices: [
        { id: 'a', text: 'Cerebellum' },
        { id: 'b', text: 'Corpus Striatum' },
        { id: 'c', text: 'Occipital lobe' },
        { id: 'd', text: 'Medulla Oblongata' },
      ],
      correctAnswer: 'a',
      explanation: 'The cerebellum coordinates voluntary motor activities, fine movement precision, posture, and equilibrium. Alcohol suppresses GABAergic cerebellar Purkinje cell firing, causing cerebellar ataxia, dysmetria, and loss of balance.',
      linkedHotspotId: 'hp_cerebellum',
    },
  ],
};

export const SENSE_ORGANS_EYE_PUBLISHED_LESSON: VisualLessonPublishedPayload = {
  lessonId: 'les_sense_organs',
  title: 'Human Eye: Retinal Photoreceptors, Optical Refraction & Accommodation',
  slug: 'sense-organs',
  subject: 'Biology — Zoology',
  chapter: 'Human Physiology',
  topic: 'Sensory Organs & Photoreception',
  publicationId: 'pub_eye_2082_v1',
  revisionNumber: 1,
  status: 'PUBLISHED',
  publishedAt: '2026-11-25T12:00:00Z',
  objectives: [
    'Identify the 3 coats of the eyeball: fibrous tunic (sclera/cornea), vascular tunic (choroid/ciliary body/iris), and sensory tunic (retina)',
    'Explain the mechanism of optical accommodation for near and distant vision by ciliary muscle contraction',
    'Compare rod cells (scotopic vision, rhodopsin) with cone cells (photopic/color vision, photopsin, foveal concentration)',
    'Trace the visual pathway from photoreceptor hyperpolarization to bipolar cells, ganglion cells, and the optic nerve',
  ],
  manifest: {
    schemaVersion: '1.0',
    assetId: 'ast_eye_visual',
    assetVersionId: 'ast_ver_eye_01',
    kind: 'SIMULATION',
    title: 'Human Eye Refractive Optics & Retinal Transduction',
    sourceUrl: '/art/eye.png',
    fallbackUrl: '/art/eye.png',
    thumbnailUrl: '/art/eye.png',
    checksumSha256: '888899990000aaaabbbbccccddddeeeeffff1111222233334444555566667777',
    simulation: {
      engine: 'stage_drift',
      playbackModes: ['forward', 'loop'],
      defaultSpeed: 1,
      steps: [
        {
          label: 'Corneal Refraction & Pupil Entry',
          note: 'Light rays encounter the anterior transparent cornea, which accounts for ~70% of total optical refractive power (approx 43 diopters).',
          drift: 'along',
        },
        {
          label: 'Ciliary Accommodation for Near Vision',
          note: 'For near objects (<6m), parasympathetic ciliary muscles contract, relaxing suspensory zonules; the crystalline lens becomes more convex and rounded.',
          drift: 'pulse',
        },
        {
          label: 'Retinal Image Inversion',
          note: 'Light focuses a real, inverted, and diminished image onto the neural retina across the fovea centralis.',
          drift: 'along',
        },
        {
          label: 'Rhodopsin Photobleaching & Transduction',
          note: 'Photons hit rhodopsin, isomerizing 11-cis-retinal into all-trans-retinal. Transducin activates PDE, lowering cGMP and hyperpolarizing the photoreceptor.',
          drift: 'to-blood',
        },
      ],
    },
    hotspots: [
      { id: 'hp_cornea', label: 'Cornea (Avascular Window)', explanation: 'Clear anterior convex non-vascularized structure providing major fixed refractive power to incoming light.' },
      { id: 'hp_lens', label: 'Crystalline Biconvex Lens', explanation: 'Flexible transparent proteinaceous disc that fine-tunes focal length through active dynamic accommodation.' },
      { id: 'hp_ciliary', label: 'Ciliary Body & Zonules', explanation: 'Smooth muscle ring that controls lens curvature and continuously secretes aqueous humor into the anterior chamber.' },
      { id: 'hp_fovea', label: 'Fovea Centralis (Macula Lutea)', explanation: 'Depression at optical center composed exclusively of tightly packed cone photoreceptors (1:1 ganglion ratio) delivering maximal visual acuity.' },
      { id: 'hp_blind_spot', label: 'Optic Disc (Blind Spot)', explanation: 'Site where optic nerve fibers and central retinal vessels exit the eyeball; contains zero photoreceptor rods or cones.' },
      { id: 'hp_optic_nerve', label: 'Optic Nerve (Cranial Nerve II)', explanation: 'Bundle of over 1 million myelinated retinal ganglion cell axons carrying impulses toward the lateral geniculate nucleus.' },
    ],
    accessibility: {
      description: 'Horizontal horizontal cross-section of the human eyeball illustrating cornea, iris, pupil, lens, ciliary body, vitreous humor, fovea, and optic nerve.',
      reducedMotionSupported: true,
      screenReaderKeyPoints: [
        'The fovea centralis contains only cone photoreceptors and provides the sharpest daylight resolution',
        'The blind spot (optic disc) lacks both rods and cones because ganglion axons exit the globe there',
        'Near accommodation requires ciliary muscle contraction, which releases tension on suspensory zonules, allowing the lens to bulge',
      ],
    },
    tags: ['eye_anatomy', 'optics', 'photoreception', 'cee_biology'],
  },
  practiceQuestions: [
    {
      id: 'q_eye_01',
      prompt: 'In the human eye, the region of highest visual acuity (sharpest resolution) is the Fovea Centralis, which is characterized by containing:',
      choices: [
        { id: 'a', text: 'Exclusively densely packed cone photoreceptors and no rod cells' },
        { id: 'b', text: 'Equal proportions of rod cells and cone cells' },
        { id: 'c', text: 'Exclusively rod cells sensitive to dim scotopic light' },
        { id: 'd', text: 'A dense cluster of myelinated nerve fibers with no photoreceptors' },
      ],
      correctAnswer: 'a',
      explanation: 'The fovea centralis, located in the center of the macula lutea, is a specialized 0.35mm pit containing exclusively cone cells with a 1:1 synaptic ratio to bipolar and ganglion cells, providing maximum visual resolution and color discrimination.',
      linkedHotspotId: 'hp_fovea',
    },
    {
      id: 'q_eye_02',
      prompt: 'During active visual accommodation to clearly focus on an object brought close to the eyes (near point), what physiological change occurs in the ciliary apparatus?',
      choices: [
        { id: 'a', text: 'Ciliary muscle contracts, relaxing suspensory ligaments, causing the crystalline lens to become more convex' },
        { id: 'b', text: 'Ciliary muscle relaxes, tightening suspensory ligaments, flattening the crystalline lens' },
        { id: 'c', text: 'Ciliary muscle contracts, pulling suspensory ligaments taut to thin the lens' },
        { id: 'd', text: 'Pupil dilates completely while the lens curvature remains fixed' },
      ],
      correctAnswer: 'a',
      explanation: 'Accommodation for near vision involves parasympathetic activation causing the circular ciliary muscle to contract. This reduces the diameter of the ciliary ring, relieving tension on the suspensory zonules (ligaments). The elastic lens bulges and becomes more convex, increasing refractive power.',
      linkedHotspotId: 'hp_ciliary',
    },
    {
      id: 'q_eye_03',
      prompt: 'Rhodopsin (visual purple), the photosensitive pigment present in retinal rod cells, is biochemically composed of the protein opsin bonded to:',
      choices: [
        { id: 'a', text: '11-cis-retinal (an aldehyde of Vitamin A)' },
        { id: 'b', text: 'Retinoic acid' },
        { id: 'c', text: 'Beta-carotene directly' },
        { id: 'd', text: 'All-trans-retinol exclusively' },
      ],
      correctAnswer: 'a',
      explanation: 'Rhodopsin is a conjugated G-protein-coupled receptor protein consisting of scotopsin covalently linked to the chromophore 11-cis-retinal, an aldehyde derivative of Vitamin A. Light absorption isomerizes 11-cis-retinal into all-trans-retinal, initiating phototransduction.',
      linkedHotspotId: 'hp_cornea',
    },
  ],
};

export const CANONICAL_LESSONS_MAP: Record<string, VisualLessonPublishedPayload> = {
  'human-heart': HUMAN_HEART_PUBLISHED_LESSON,
  'nephron': NEPHRON_PUBLISHED_LESSON,
  'gas-exchange': GAS_EXCHANGE_PUBLISHED_LESSON,
  'synapse': SYNAPSE_PUBLISHED_LESSON,
  'reflex-arc': REFLEX_ARC_PUBLISHED_LESSON,
  'neuron': NEURON_SIGNALS_PUBLISHED_LESSON,
  'human-brain': HUMAN_BRAIN_PUBLISHED_LESSON,
  'sense-organs': SENSE_ORGANS_EYE_PUBLISHED_LESSON,
};

export const CANONICAL_LESSONS_LIST: VisualLessonPublishedPayload[] = Object.values(CANONICAL_LESSONS_MAP);

