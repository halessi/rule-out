import type { BayObject, CatalogueEntry, Category } from './types.ts';

// The fixed action catalogue. Every case uses the same list; a case sheet
// authors the results that matter and every other action returns its default.
// Times are game seconds. Default results are deliberately bland "normal"
// findings and must be reviewed per case when they could contradict the story.

const MIN = 60;

type Row = [id: string, label: string, time_s: number, delay_s: number, result: string, aliases?: string[]];

function rows(category: Category, via: (BayObject | 'order')[], list: Row[]): CatalogueEntry[] {
  return list.map(([id, label, time_s, delay_s, defaultResult, aliases]) => ({
    id, label, category, time_s, delay_s, defaultResult, via, aliases,
  }));
}

const LAB_DRAW = 1 * MIN; // placing the order and drawing the sample
const LAB_FAST = 25 * MIN;
const LAB_STD = 50 * MIN;
const LAB_SLOW = 90 * MIN;
const MICRO = 24 * 60 * MIN; // cultures do not come back during a case

export const CATALOGUE: CatalogueEntry[] = [
  // ── Bay: the patient ────────────────────────────────────────────────
  ...rows('history', ['patient'], [
    ['hx_presenting', 'Ask about the presenting complaint', 3 * MIN, 0, 'Nothing further to add.'],
    ['hx_pmh', 'Ask about past history, medicines, allergies', 2 * MIN, 0, 'No significant past history. No regular medicines. No allergies.'],
    ['hx_social', 'Ask about social history and travel', 1 * MIN, 0, 'Lives with family. Non-smoker. Drinks occasionally. No recent travel.'],
    ['hx_family', 'Ask about family history', 1 * MIN, 0, 'Nothing relevant in the family.'],
    ['hx_ros', 'Run a review of systems', 2 * MIN, 0, 'Otherwise negative.'],
  ]),
  ...rows('exam', ['patient'], [
    ['ex_general', 'Look at the patient (general inspection)', 1 * MIN, 0, 'Comfortable at rest. Pink and well perfused.'],
    ['ex_jvp', 'Check the neck veins', 1 * MIN, 0, 'JVP not raised.'],
    ['ex_abdo', 'Examine the abdomen', 2 * MIN, 0, 'Soft, non-tender, no masses.'],
    ['ex_legs', 'Examine the legs', 1 * MIN, 0, 'No swelling or tenderness. Pulses present.'],
    ['ex_neuro', 'Quick neurological exam', 2 * MIN, 0, 'Alert and oriented. No focal deficit.'],
    ['ex_skin', 'Check skin, perfusion and capillary refill', 1 * MIN, 0, 'Warm peripheries. Capillary refill under 2 seconds.'],
    ['ex_rectal', 'Rectal examination', 2 * MIN, 0, 'Brown stool on the glove. No blood or masses.'],
  ]),
  ...rows('exam', ['stethoscope'], [
    ['ex_heart', 'Listen to the heart', 1 * MIN, 0, 'Heart sounds normal. No murmurs.'],
    ['ex_lungs', 'Listen to the lungs', 1 * MIN, 0, 'Clear, with equal air entry.'],
  ]),
  ...rows('bedside', ['ultrasound'], [
    ['pocus_cardiac', 'Point-of-care echo (heart)', 5 * MIN, 0, 'Normal LV and RV size and function. No effusion.', ['pocus', 'echo', 'bedside echo']],
    ['pocus_lung', 'Point-of-care lung ultrasound', 4 * MIN, 0, 'Lung sliding present. A-lines bilaterally.', ['pocus lung']],
    ['pocus_dvt', 'Compression ultrasound of the legs', 5 * MIN, 0, 'Femoral and popliteal veins fully compressible.', ['dvt scan', 'leg ultrasound']],
    ['pocus_abdo', 'Point-of-care abdomen (FAST / aorta)', 4 * MIN, 0, 'No free fluid. Aorta not dilated.', ['fast', 'aorta']],
  ]),
  ...rows('bedside', ['ecg', 'order'], [
    ['ecg_12', '12-lead ECG', 4 * MIN, 0, 'Sinus rhythm. Normal axis. No acute ST or T-wave changes.', ['ecg', 'ekg']],
  ]),
  ...rows('bedside', ['order'], [
    ['bs_glucose', 'Fingerstick glucose', 1 * MIN, 0, 'Glucose 104 mg/dL.', ['bm', 'cbg', 'sugar']],
    ['bs_urine_dip', 'Urine dipstick', 2 * MIN, 0, 'Negative for blood, protein, leukocytes and nitrites.', ['ua dip']],
    ['bs_upt', 'Urine pregnancy test', 2 * MIN, 0, 'Negative.', ['hcg', 'pregnancy']],
    ['bs_peak_flow', 'Peak expiratory flow', 2 * MIN, 0, 'Within the predicted range.', ['pefr']],
    ['bs_orthostatics', 'Orthostatic vitals', 4 * MIN, 0, 'No postural drop.', ['postural bp']],
  ]),

  // ── Labs ────────────────────────────────────────────────────────────
  ...rows('lab', ['order'], [
    ['lab_cbc', 'Full blood count (CBC)', LAB_DRAW, LAB_FAST, 'Hb 13.6 g/dL, WCC 7.8, platelets 245. Normal.', ['fbc', 'blood count', 'hemoglobin']],
    ['lab_bmp', 'Basic metabolic panel (U&E)', LAB_DRAW, LAB_STD, 'Na 139, K 4.2, Cl 103, HCO3 24, BUN 14 mg/dL, creatinine 0.9 mg/dL. Normal.', ['u&e', 'electrolytes', 'renal']],
    ['lab_cmp', 'Comprehensive metabolic panel', LAB_DRAW, LAB_STD, 'Electrolytes, renal and liver tests normal.', ['cmp']],
    ['lab_lft', 'Liver function tests', LAB_DRAW, LAB_STD, 'ALT 24, AST 22, ALP 80, bilirubin 0.6. Normal.', ['lfts']],
    ['lab_mg', 'Magnesium', LAB_DRAW, LAB_STD, 'Mg 2.0 mg/dL. Normal.'],
    ['lab_phos', 'Phosphate', LAB_DRAW, LAB_STD, 'Phosphate 3.4 mg/dL. Normal.'],
    ['lab_ca', 'Calcium (adjusted)', LAB_DRAW, LAB_STD, 'Corrected calcium 9.4 mg/dL. Normal.'],
    ['lab_coag', 'Coagulation screen (PT/INR, aPTT)', LAB_DRAW, LAB_STD, 'INR 1.0, aPTT 30 s. Normal.', ['inr', 'pt', 'aptt', 'clotting']],
    ['lab_fibrinogen', 'Fibrinogen', LAB_DRAW, LAB_STD, 'Fibrinogen 300 mg/dL. Normal.'],
    ['lab_ddimer', 'D-dimer', LAB_DRAW, LAB_STD, 'D-dimer 0.3 mg/L FEU. Normal.', ['dimer']],
    ['lab_trop', 'High-sensitivity troponin', LAB_DRAW, LAB_STD, 'hs-troponin 6 ng/L. Normal.', ['troponin', 'trop']],
    ['lab_trop_repeat', 'Repeat high-sensitivity troponin (delta)', LAB_DRAW, 2 * LAB_STD, 'Repeat hs-troponin 6 ng/L. No change.', ['delta troponin']],
    ['lab_ck', 'Creatine kinase', LAB_DRAW, LAB_STD, 'CK 110 U/L. Normal.', ['cpk']],
    ['lab_bnp', 'NT-proBNP', LAB_DRAW, LAB_STD, 'NT-proBNP 90 pg/mL. Normal.', ['bnp']],
    ['lab_lactate', 'Lactate', LAB_DRAW, 10 * MIN, 'Lactate 1.1 mmol/L. Normal.'],
    ['lab_vbg', 'Venous blood gas', LAB_DRAW, 10 * MIN, 'pH 7.38, pCO2 46 mmHg, HCO3 25. Normal.', ['vbg']],
    ['lab_abg', 'Arterial blood gas', 3 * MIN, 10 * MIN, 'pH 7.41, pCO2 39 mmHg, pO2 95 mmHg on room air. Normal.', ['abg', 'blood gas']],
    ['lab_crp', 'C-reactive protein', LAB_DRAW, LAB_STD, 'CRP 3 mg/L. Normal.', ['crp']],
    ['lab_esr', 'ESR', LAB_DRAW, LAB_SLOW, 'ESR 12 mm/h. Normal.'],
    ['lab_procalcitonin', 'Procalcitonin', LAB_DRAW, LAB_SLOW, 'Procalcitonin 0.04 ng/mL. Normal.', ['pct']],
    ['lab_lipase', 'Lipase', LAB_DRAW, LAB_STD, 'Lipase 32 U/L. Normal.', ['amylase']],
    ['lab_tsh', 'TSH', LAB_DRAW, LAB_SLOW, 'TSH 1.8 mU/L. Normal.', ['thyroid']],
    ['lab_ft4', 'Free T4', LAB_DRAW, LAB_SLOW, 'Free T4 1.2 ng/dL. Normal.'],
    ['lab_cortisol', 'Random cortisol', LAB_DRAW, LAB_SLOW, 'Cortisol 15 µg/dL. Normal.'],
    ['lab_hba1c', 'HbA1c', LAB_DRAW, LAB_SLOW, 'HbA1c 5.4%. Normal.'],
    ['lab_ketones', 'Serum ketones (beta-hydroxybutyrate)', LAB_DRAW, 15 * MIN, 'Ketones 0.2 mmol/L. Normal.', ['bhb']],
    ['lab_osm', 'Serum osmolality', LAB_DRAW, LAB_STD, 'Osmolality 288 mOsm/kg. Normal.'],
    ['lab_ammonia', 'Ammonia', LAB_DRAW, LAB_STD, 'Ammonia 25 µg/dL. Normal.'],
    ['lab_urate', 'Uric acid', LAB_DRAW, LAB_STD, 'Uric acid 5.2 mg/dL. Normal.'],
    ['lab_ldh', 'LDH', LAB_DRAW, LAB_STD, 'LDH 180 U/L. Normal.'],
    ['lab_haptoglobin', 'Haptoglobin', LAB_DRAW, LAB_SLOW, 'Haptoglobin 120 mg/dL. Normal.'],
    ['lab_retic', 'Reticulocyte count', LAB_DRAW, LAB_SLOW, 'Reticulocytes 1.2%. Normal.'],
    ['lab_film', 'Blood film', LAB_DRAW, LAB_SLOW, 'Normal red cell, white cell and platelet morphology.', ['smear']],
    ['lab_ferritin', 'Ferritin and iron studies', LAB_DRAW, LAB_SLOW, 'Ferritin 110 ng/mL. Iron studies normal.', ['iron']],
    ['lab_b12_folate', 'B12 and folate', LAB_DRAW, LAB_SLOW, 'B12 and folate normal.'],
    ['lab_group_screen', 'Group and screen', LAB_DRAW, LAB_STD, 'Group O positive. Antibody screen negative.', ['type and screen', 'g&s']],
    ['lab_crossmatch', 'Crossmatch 2 units', LAB_DRAW, LAB_SLOW, '2 units crossmatched and available.', ['cross match', 'xm']],
    ['lab_tox_paracetamol', 'Paracetamol (acetaminophen) level', LAB_DRAW, LAB_STD, 'Not detected.', ['acetaminophen', 'tylenol level']],
    ['lab_tox_salicylate', 'Salicylate level', LAB_DRAW, LAB_STD, 'Not detected.', ['aspirin level']],
    ['lab_ethanol', 'Blood alcohol', LAB_DRAW, LAB_STD, 'Not detected.', ['etoh']],
    ['lab_uds', 'Urine drug screen', 2 * MIN, LAB_STD, 'Negative.', ['tox screen']],
    ['lab_digoxin', 'Digoxin level', LAB_DRAW, LAB_STD, 'Not detected.'],
    ['lab_lithium', 'Lithium level', LAB_DRAW, LAB_STD, 'Not detected.'],
    ['lab_ua', 'Urinalysis with microscopy', 2 * MIN, LAB_STD, 'No cells, casts or crystals.', ['urinalysis']],
    ['lab_urine_na', 'Urine sodium and osmolality', 2 * MIN, LAB_STD, 'Urine Na 60 mmol/L, osmolality 450.'],
    ['lab_bhcg', 'Serum beta-hCG', LAB_DRAW, LAB_STD, 'Negative.', ['quantitative hcg']],
    ['lab_csf', 'CSF analysis (after lumbar puncture)', 1 * MIN, LAB_STD, 'No CSF sample. Do a lumbar puncture first.'],
    ['lab_ascitic', 'Ascitic fluid analysis', 1 * MIN, LAB_STD, 'No fluid sample available.'],
    ['lab_pleural', 'Pleural fluid analysis', 1 * MIN, LAB_STD, 'No fluid sample available.'],
    ['lab_hiv', 'HIV test', LAB_DRAW, LAB_SLOW, 'Negative.'],
    ['lab_hep', 'Hepatitis serology', LAB_DRAW, LAB_SLOW, 'Negative.'],
    ['lab_covid_flu', 'Respiratory viral PCR (COVID, influenza, RSV)', 2 * MIN, LAB_SLOW, 'Not detected.', ['covid', 'flu', 'viral swab']],
    ['lab_ana', 'ANA', LAB_DRAW, MICRO, 'Pending at end of shift.'],
    ['lab_complement', 'Complement C3/C4', LAB_DRAW, MICRO, 'Pending at end of shift.'],
    ['lab_cortisol_stim', 'Short Synacthen test', 30 * MIN, LAB_SLOW, 'Appropriate cortisol rise.', ['acth stim']],
    ['lab_carboxy', 'Carboxyhaemoglobin', LAB_DRAW, 10 * MIN, 'COHb 1%. Normal.', ['cohb', 'carbon monoxide']],
    ['lab_methb', 'Methaemoglobin', LAB_DRAW, 10 * MIN, 'MetHb 0.5%. Normal.'],
  ]),
  ...rows('micro', ['order'], [
    ['mic_blood_cx', 'Blood cultures x2', 3 * MIN, MICRO, 'No growth so far (final in 5 days).', ['cultures']],
    ['mic_urine_cx', 'Urine culture', 2 * MIN, MICRO, 'No growth so far.'],
    ['mic_sputum_cx', 'Sputum culture', 2 * MIN, MICRO, 'No sample produced.'],
    ['mic_stool', 'Stool culture and C. difficile', 2 * MIN, MICRO, 'No sample produced.', ['c diff']],
    ['mic_legionella', 'Urinary Legionella and pneumococcal antigen', 2 * MIN, LAB_SLOW, 'Negative.'],
    ['mic_malaria', 'Malaria smear and antigen', LAB_DRAW, LAB_SLOW, 'Negative.'],
  ]),

  // ── Imaging ─────────────────────────────────────────────────────────
  ...rows('imaging', ['order'], [
    ['img_cxr', 'Chest X-ray (portable)', 2 * MIN, 20 * MIN, 'No acute cardiopulmonary abnormality.', ['cxr', 'chest xray', 'chest film']],
    ['img_axr', 'Abdominal X-ray', 2 * MIN, 30 * MIN, 'Normal bowel gas pattern.', ['axr']],
    ['img_ct_head', 'CT head (non-contrast)', 2 * MIN, 35 * MIN, 'No acute intracranial abnormality.', ['ct brain']],
    ['img_cta_head_neck', 'CT angiogram head and neck', 2 * MIN, 45 * MIN, 'No large-vessel occlusion or dissection.', ['cta head']],
    ['img_ctpa', 'CT pulmonary angiogram', 2 * MIN, 45 * MIN, 'No pulmonary embolism. Lungs clear.', ['ctpa', 'ct chest pe', 'pe study']],
    ['img_ct_chest', 'CT chest with contrast', 2 * MIN, 45 * MIN, 'No acute abnormality.'],
    ['img_cta_aorta', 'CT aortogram', 2 * MIN, 45 * MIN, 'No aortic dissection or aneurysm.', ['dissection protocol']],
    ['img_ct_abdo', 'CT abdomen and pelvis with contrast', 2 * MIN, 50 * MIN, 'No acute abdominal or pelvic abnormality.', ['ct ap', 'ct abdomen']],
    ['img_ct_kub', 'CT KUB (non-contrast)', 2 * MIN, 40 * MIN, 'No renal or ureteric calculi.', ['ct stone']],
    ['img_ct_cspine', 'CT cervical spine', 2 * MIN, 40 * MIN, 'No fracture.'],
    ['img_mri_brain', 'MRI brain', 3 * MIN, 120 * MIN, 'No acute abnormality.', ['mri head']],
    ['img_mri_spine', 'MRI whole spine', 3 * MIN, 150 * MIN, 'No cord compression.'],
    ['img_us_abdo', 'Formal ultrasound abdomen', 2 * MIN, 90 * MIN, 'Normal liver, gallbladder, kidneys and spleen.', ['ruq ultrasound']],
    ['img_us_renal', 'Formal renal ultrasound', 2 * MIN, 90 * MIN, 'No hydronephrosis.'],
    ['img_us_pelvis', 'Pelvic ultrasound', 2 * MIN, 90 * MIN, 'Normal.'],
    ['img_us_dvt', 'Formal venous duplex legs', 2 * MIN, 120 * MIN, 'No deep vein thrombosis.', ['duplex']],
    ['img_echo', 'Formal transthoracic echo', 2 * MIN, 180 * MIN, 'Normal biventricular size and function.', ['tte', 'echocardiogram']],
    ['img_vq', 'V/Q scan', 2 * MIN, 180 * MIN, 'Low probability.', ['vq', 'ventilation perfusion']],
    ['img_xr_limb', 'X-ray of a limb', 2 * MIN, 30 * MIN, 'No fracture.'],
  ]),

  // ── Treatments ──────────────────────────────────────────────────────
  ...rows('treatment', ['order'], [
    ['tx_iv', 'Insert IV cannula', 2 * MIN, 0, 'IV access obtained.', ['cannula', 'iv access', 'line']],
    ['tx_iv_2', 'Second large-bore IV', 2 * MIN, 0, 'Second large-bore IV placed.'],
    ['tx_o2', 'Oxygen by nasal cannula', 1 * MIN, 0, 'Oxygen started.', ['oxygen', 'nasal cannula']],
    ['tx_o2_nrb', 'Oxygen by non-rebreather mask', 1 * MIN, 0, 'High-flow oxygen started.', ['nrb', '15l']],
    ['tx_hfnc', 'High-flow nasal oxygen', 3 * MIN, 0, 'High-flow nasal oxygen running.', ['hfnc', 'optiflow']],
    ['tx_niv', 'Non-invasive ventilation (BiPAP)', 5 * MIN, 0, 'NIV started.', ['bipap', 'cpap', 'niv']],
    ['tx_fluid_500', 'Crystalloid bolus 500 mL', 2 * MIN, 0, 'Bolus running.', ['bolus', 'saline', 'fluids']],
    ['tx_fluid_1l', 'Crystalloid bolus 1 L', 2 * MIN, 0, 'Bolus running.', ['1l bolus']],
    ['tx_maint_fluids', 'Maintenance IV fluids', 1 * MIN, 0, 'Maintenance fluids running.'],
    ['tx_blood', 'Transfuse packed red cells', 3 * MIN, 0, 'Transfusion started.', ['prbc', 'blood transfusion']],
    ['tx_mtp', 'Activate massive transfusion protocol', 2 * MIN, 0, 'Massive transfusion protocol activated.', ['mtp']],
    ['tx_heparin_ufh', 'Unfractionated heparin (bolus + infusion)', 2 * MIN, 0, 'Heparin bolus given and infusion running.', ['ufh', 'heparin drip', 'anticoagulation']],
    ['tx_lmwh', 'Enoxaparin (treatment dose)', 2 * MIN, 0, 'Enoxaparin given.', ['lmwh', 'lovenox', 'clexane']],
    ['tx_doac', 'Apixaban (treatment dose)', 1 * MIN, 0, 'Apixaban given.', ['doac', 'eliquis']],
    ['tx_tpa', 'Systemic thrombolysis (alteplase)', 3 * MIN, 0, 'Alteplase given.', ['alteplase', 'tpa', 'lysis']],
    ['tx_aspirin', 'Aspirin 300 mg', 1 * MIN, 0, 'Aspirin given.', ['asa']],
    ['tx_p2y12', 'Ticagrelor loading dose', 1 * MIN, 0, 'Ticagrelor given.', ['clopidogrel', 'ticagrelor']],
    ['tx_gtn', 'Nitroglycerin (GTN)', 1 * MIN, 0, 'GTN given.', ['nitro', 'gtn', 'nitroglycerin']],
    ['tx_morphine', 'IV morphine', 1 * MIN, 0, 'Morphine given.', ['opioid', 'analgesia']],
    ['tx_paracetamol', 'Paracetamol (acetaminophen)', 1 * MIN, 0, 'Paracetamol given.', ['acetaminophen', 'tylenol']],
    ['tx_ondansetron', 'Ondansetron', 1 * MIN, 0, 'Ondansetron given.', ['antiemetic', 'zofran']],
    ['tx_furosemide', 'IV furosemide', 1 * MIN, 0, 'Furosemide given.', ['lasix', 'diuretic']],
    ['tx_salbutamol', 'Salbutamol (albuterol) nebuliser', 2 * MIN, 0, 'Nebuliser running.', ['albuterol', 'neb', 'ventolin']],
    ['tx_ipratropium', 'Ipratropium nebuliser', 2 * MIN, 0, 'Nebuliser running.', ['atrovent']],
    ['tx_steroid', 'Systemic steroid (methylprednisolone)', 1 * MIN, 0, 'Steroid given.', ['prednisolone', 'hydrocortisone', 'solumedrol']],
    ['tx_mag', 'IV magnesium sulfate', 2 * MIN, 0, 'Magnesium running.'],
    ['tx_abx_broad', 'Broad-spectrum IV antibiotics', 2 * MIN, 0, 'Antibiotics given.', ['antibiotics', 'pip tazo', 'ceftriaxone']],
    ['tx_abx_cap', 'Community-acquired pneumonia antibiotics', 2 * MIN, 0, 'Antibiotics given.', ['cap antibiotics']],
    ['tx_abx_meningitis', 'Ceftriaxone + vancomycin (meningitic doses)', 2 * MIN, 0, 'Antibiotics given.', ['meningitis antibiotics', 'ceftriaxone vancomycin']],
    ['tx_ceftriaxone', 'IV ceftriaxone 1 g', 1 * MIN, 0, 'Ceftriaxone given.', ['rocephin']],
    ['tx_acyclovir', 'IV acyclovir', 2 * MIN, 0, 'Acyclovir running.', ['aciclovir', 'antiviral']],
    ['tx_dexamethasone', 'IV dexamethasone', 1 * MIN, 0, 'Dexamethasone given.', ['dex', 'decadron']],
    ['tx_noradrenaline', 'Noradrenaline (norepinephrine) infusion', 3 * MIN, 0, 'Vasopressor running.', ['norepinephrine', 'levophed', 'pressor']],
    ['tx_adrenaline_im', 'IM adrenaline (epinephrine)', 1 * MIN, 0, 'Adrenaline given.', ['epinephrine', 'epipen']],
    ['tx_insulin', 'IV insulin infusion', 2 * MIN, 0, 'Insulin infusion running.', ['insulin drip']],
    ['tx_dextrose', 'IV dextrose', 1 * MIN, 0, 'Dextrose given.', ['d50', 'glucose']],
    ['tx_potassium', 'IV potassium replacement', 1 * MIN, 0, 'Potassium running.'],
    ['tx_calcium', 'IV calcium gluconate', 1 * MIN, 0, 'Calcium given.'],
    ['tx_shift_k', 'Insulin-dextrose for hyperkalaemia', 2 * MIN, 0, 'Given.'],
    ['tx_ppi', 'IV proton pump inhibitor', 1 * MIN, 0, 'PPI given.', ['pantoprazole', 'omeprazole']],
    ['tx_octreotide', 'Octreotide infusion', 2 * MIN, 0, 'Octreotide running.'],
    ['tx_txa', 'Tranexamic acid', 2 * MIN, 0, 'TXA given.', ['txa']],
    ['tx_vitk', 'Vitamin K', 1 * MIN, 0, 'Vitamin K given.'],
    ['tx_pcc', 'Prothrombin complex concentrate', 3 * MIN, 0, 'PCC given.', ['beriplex', 'kcentra']],
    ['tx_amiodarone', 'IV amiodarone', 2 * MIN, 0, 'Amiodarone running.'],
    ['tx_bblocker', 'IV metoprolol', 1 * MIN, 0, 'Metoprolol given.', ['beta blocker', 'metoprolol']],
    ['tx_diltiazem', 'IV diltiazem', 1 * MIN, 0, 'Diltiazem given.'],
    ['tx_adenosine', 'Adenosine', 1 * MIN, 0, 'Adenosine given.'],
    ['tx_atropine', 'Atropine', 1 * MIN, 0, 'Atropine given.'],
    ['tx_naloxone', 'Naloxone', 1 * MIN, 0, 'Naloxone given.', ['narcan']],
    ['tx_thiamine', 'IV thiamine', 1 * MIN, 0, 'Thiamine given.', ['pabrinex']],
    ['tx_benzo', 'IV lorazepam', 1 * MIN, 0, 'Lorazepam given.', ['ativan', 'benzodiazepine']],
    ['tx_levetiracetam', 'IV levetiracetam', 2 * MIN, 0, 'Levetiracetam running.', ['keppra']],
    ['tx_nac', 'N-acetylcysteine infusion', 2 * MIN, 0, 'NAC running.', ['acetylcysteine']],
    ['tx_hydrocortisone', 'IV hydrocortisone 100 mg', 1 * MIN, 0, 'Hydrocortisone given.'],
    ['tx_antihypertensive', 'IV labetalol', 1 * MIN, 0, 'Labetalol given.', ['labetalol']],
    ['tx_esmolol', 'Esmolol infusion', 2 * MIN, 0, 'Esmolol running.'],
    ['tx_bicarb', 'IV sodium bicarbonate', 1 * MIN, 0, 'Bicarbonate given.'],
  ]),

  // ── Procedures ──────────────────────────────────────────────────────
  ...rows('procedure', ['order'], [
    ['pr_urinary_catheter', 'Urinary catheter', 4 * MIN, 0, 'Catheter placed.', ['foley']],
    ['pr_ng_tube', 'Nasogastric tube', 4 * MIN, 0, 'NG tube placed.', ['ngt']],
    ['pr_arterial_line', 'Arterial line', 8 * MIN, 0, 'Arterial line placed.', ['art line']],
    ['pr_central_line', 'Central venous line', 12 * MIN, 0, 'Central line placed.', ['cvc']],
    ['pr_intubate', 'Rapid sequence intubation', 8 * MIN, 0, 'Patient intubated.', ['rsi', 'intubation']],
    ['pr_chest_drain', 'Chest drain', 12 * MIN, 0, 'Drain placed.', ['chest tube']],
    ['pr_needle_decompression', 'Needle decompression', 2 * MIN, 0, 'Needle decompression performed.'],
    ['pr_pericardiocentesis', 'Pericardiocentesis', 10 * MIN, 0, 'Pericardiocentesis performed.'],
    ['pr_lp', 'Lumbar puncture', 15 * MIN, 0, 'LP performed.'],
    ['pr_cardioversion', 'Synchronised cardioversion', 5 * MIN, 0, 'Cardioversion performed.', ['dccv']],
    ['pr_pacing', 'Transcutaneous pacing', 4 * MIN, 0, 'Pacing pads on.'],
    ['pr_paracentesis', 'Diagnostic paracentesis', 10 * MIN, 0, 'Paracentesis performed.'],
    ['pr_endoscopy', 'Urgent upper endoscopy (calls GI)', 3 * MIN, 60 * MIN, 'No bleeding source found.', ['ogd', 'egd', 'scope']],
  ]),

  // ── Consults ────────────────────────────────────────────────────────
  ...rows('consult', ['order'], [
    ['co_cardiology', 'Call cardiology', 3 * MIN, 0, 'Cardiology will see the patient.'],
    ['co_cath', 'Activate the cath lab', 2 * MIN, 0, 'Cath lab team paged.', ['stemi call']],
    ['co_icu', 'Call ICU', 3 * MIN, 0, 'ICU will review.', ['critical care', 'itu']],
    ['co_pert', 'Call the PE response team', 3 * MIN, 0, 'PE response team paged.', ['pert']],
    ['co_resp', 'Call respiratory medicine', 3 * MIN, 0, 'Respiratory will review.', ['pulmonology']],
    ['co_gen_surg', 'Call general surgery', 3 * MIN, 0, 'Surgery will review.'],
    ['co_vasc', 'Call vascular surgery', 3 * MIN, 0, 'Vascular will review.'],
    ['co_cardiothoracic', 'Call cardiothoracic surgery', 3 * MIN, 0, 'Cardiothoracic will review.'],
    ['co_gi', 'Call gastroenterology', 3 * MIN, 0, 'GI will review.', ['endoscopy']],
    ['co_neuro', 'Call neurology / stroke team', 3 * MIN, 0, 'Neurology will review.', ['stroke']],
    ['co_ir', 'Call interventional radiology', 3 * MIN, 0, 'IR will review.'],
    ['co_tox', 'Call poisons / toxicology', 3 * MIN, 0, 'Toxicology advice received.'],
    ['co_obgyn', 'Call obstetrics and gynaecology', 3 * MIN, 0, 'O&G will review.'],
    ['co_renal', 'Call nephrology', 3 * MIN, 0, 'Nephrology will review.'],
    ['co_medicine', 'Refer to the medical team', 3 * MIN, 0, 'Medical team accepts the referral.'],
  ]),
];

export const BY_ID: Record<string, CatalogueEntry> = Object.fromEntries(CATALOGUE.map((e) => [e.id, e]));

export const ORDERABLES = CATALOGUE.filter((e) => e.via.includes('order'));

export function actionsFor(obj: BayObject): CatalogueEntry[] {
  return CATALOGUE.filter((e) => e.via.includes(obj));
}

/** Simple ranked prefix/substring search for the order computer. No free text interpretation. */
export function searchOrderables(q: string, limit = 8): CatalogueEntry[] {
  const query = q.trim().toLowerCase();
  if (!query) return [];
  const scored: { e: CatalogueEntry; s: number }[] = [];
  for (const e of ORDERABLES) {
    const names = [e.label.toLowerCase(), ...(e.aliases ?? [])];
    let best = -1;
    for (const n of names) {
      if (n.startsWith(query)) best = Math.max(best, 3);
      else if (n.split(/[\s(/-]+/).some((w) => w.startsWith(query))) best = Math.max(best, 2);
      else if (n.includes(query)) best = Math.max(best, 1);
    }
    if (best > 0) scored.push({ e, s: best });
  }
  scored.sort((a, b) => b.s - a.s || a.e.label.length - b.e.label.length);
  return scored.slice(0, limit).map((x) => x.e);
}
