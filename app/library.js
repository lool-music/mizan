// Meezan – equipment libraries
// verified: true  = checked and tested on real hardware.
// verified: false = nominal data from the model name and published specs, to be checked against the manufacturer's documentation.
// ins / outs = null when the channel count has not been confirmed: the app then reads the real count from the device.
// Users can add their own models from the Hardware page; those are saved with the app.
(() => {
  const slug = s => s.toLowerCase().replace(/\+/g, ' plus').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  // [model, ins, outs, extra match strings, flags]   flags: c = console / mixer with USB audio, d = Dante / network
  const IF = {
    'Focusrite': [['Scarlett Solo', 2, 2], ['Scarlett 2i2', 2, 2], ['Scarlett 4i4', null, null], ['Scarlett 8i6', null, null], ['Scarlett 18i8', null, null],
      ['Scarlett 18i16', null, null], ['Scarlett 18i20', 18, 20], ['Clarett+ 2Pre', null, null], ['Clarett+ 4Pre', null, null], ['Clarett+ 8Pre', null, null],
      ['Vocaster One', null, null], ['Vocaster Two', null, null]],
    'Audient': [['EVO 4', 2, 2, ['evo4']], ['EVO 8', 4, 4, ['evo8']], ['EVO 16', null, null, ['evo16']], ['iD4 MkII', 2, 2, ['id4']], ['iD14 MkII', null, null, ['id14']],
      ['iD24', null, null], ['iD44 MkII', null, null, ['id44']], ['ORIA', null, null]],
    'RME': [['Babyface Pro FS', 12, 12, ['babyface']], ['Fireface UCX II', 20, 20, ['ucx ii', 'ucx']], ['Fireface UFX II', null, null, ['ufx ii']], ['Fireface UFX III', null, null, ['ufx iii']],
      ['Fireface 802 FS', null, null, ['fireface 802']], ['Digiface USB', null, null], ['MADIface USB', null, null], ['ADI-2 Pro FS', null, null], ['ADI-2/4 Pro SE', null, null]],
    'MOTU': [['M2', 2, 2, ['motu m2']], ['M4', 4, 4, ['motu m4']], ['M6', null, null, ['motu m6']], ['UltraLite mk5', null, null, ['ultralite']], ['828 (2024)', null, null, ['motu 828']],
      ['828es', null, null], ['8pre-es', null, null], ['624', null, null, ['motu 624']], ['824', null, null, ['motu 824']]],
    'Universal Audio': [['Volt 1', null, null], ['Volt 2', 2, 2], ['Volt 176', null, null], ['Volt 276', null, null], ['Volt 4', null, null], ['Volt 476', null, null],
      ['Apollo Solo', null, null], ['Apollo Twin X', null, null, ['apollo twin']], ['Apollo x4', null, null], ['Apollo x6', null, null], ['Apollo x8', null, null], ['Apollo x8p', null, null], ['Apollo x16', null, null]],
    'PreSonus': [['AudioBox USB 96', 2, 2, ['audiobox usb']], ['AudioBox GO', null, null], ['Studio 24c', 2, 2], ['Studio 26c', null, null], ['Studio 68c', null, null],
      ['Studio 1810c', null, null], ['Studio 1824c', null, null], ['Quantum ES 2', null, null], ['Quantum ES 4', null, null], ['Revelator io24', null, null],
      ['StudioLive 32SX (USB)', null, null, ['studiolive'], 'c']],
    'Behringer': [['UMC22', 2, 2], ['UMC202HD', 2, 2, ['umc202']], ['UMC204HD', 2, 4, ['umc204']], ['UMC404HD', 4, 4, ['umc404']], ['UMC1820', 18, 20],
      ['U-Phoria UM2', 2, 2, ['um2']], ['X32 (X-USB)', 32, 32, ['x32', 'x-usb'], 'c'], ['Wing (USB)', 48, 48, ['wing'], 'c'], ['X Air XR18', 18, 18, ['xr18', 'x18'], 'c'],
      ['X Air XR16', null, null, ['xr16'], 'c'], ['X Air XR12', null, null, ['xr12'], 'c'], ['Flow 8', null, null, ['flow 8'], 'c']],
    'Midas': [['M32 / M32R / M32C (X-USB)', 32, 32, ['m32', 'x-usb'], 'c'], ['MR18', 18, 18, ['mr18'], 'c'], ['MR12', null, null, ['mr12'], 'c'], ['HD96-24', null, null, ['hd96'], 'c'],
      ['PRO series (via DN9650 / network)', null, null, ['midas pro'], 'c']],
    'Steinberg': [['UR12', 2, 2], ['UR22C', 2, 2], ['UR24C', 2, 4], ['UR44C', null, null], ['UR816C', null, null], ['IXO12', null, null], ['IXO22', null, null]],
    'Native Instruments': [['Komplete Audio 1', 2, 2], ['Komplete Audio 2', 2, 2], ['Komplete Audio 6 MK2', null, null, ['komplete audio 6']]],
    'M-Audio': [['M-Track Solo', 2, 2], ['M-Track Duo', 2, 2], ['AIR 192|4', 2, 2, ['air 192 4', 'air192']], ['AIR 192|6', null, null], ['AIR 192|8', null, null], ['AIR 192|14', null, null]],
    'Arturia': [['MiniFuse 1', null, null], ['MiniFuse 2', null, null], ['MiniFuse 4', null, null], ['AudioFuse', null, null], ['AudioFuse 8Pre', null, null]],
    'Solid State Logic': [['SSL 2', 2, 2], ['SSL 2+', 2, 4], ['SSL 2 MKII', 2, 2], ['SSL 2+ MKII', 2, 4], ['SSL 12', null, null]],
    'Antelope Audio': [['Zen Go Synergy Core', null, null, ['zen go']], ['Zen Q Synergy Core', null, null, ['zen q']], ['Discrete 4 Pro', null, null], ['Discrete 8 Pro', null, null], ['Orion Studio', null, null]],
    'Apogee': [['Duet 3', null, null], ['Symphony Desktop', null, null], ['Boom', null, null, ['apogee boom']], ['Jam X', null, null]],
    'Roland': [['Rubix22', 2, 2], ['Rubix24', null, null], ['Rubix44', null, null], ['OCTA-CAPTURE', null, null, ['octa-capture', 'octacapture']], ['STUDIO-CAPTURE', null, null]],
    'TASCAM': [['US-1x2HR', 2, 2], ['US-2x2HR', 2, 2], ['US-4x4HR', 4, 4], ['US-16x08', 16, 8], ['Model 12', null, null, ['model 12'], 'c'], ['Model 16', null, null, ['model 16'], 'c'], ['Model 24', null, null, ['model 24'], 'c']],
    'Zoom': [['UAC-2', null, null], ['AMS-22', null, null], ['AMS-44', null, null], ['LiveTrak L-8', null, null, ['l-8'], 'c'], ['LiveTrak L-12', null, null, ['l-12'], 'c'], ['H6 (USB interface)', null, null, ['zoom h6']]],
    'Allen & Heath': [['SQ-5 / SQ-6 / SQ-7 (USB)', 32, 32, ['sq-', 'sq audio'], 'c'], ['Qu-16 / Qu-24 / Qu-32 (USB)', null, null, ['qu-'], 'c'], ['CQ-12T / CQ-18T / CQ-20B', null, null, ['cq-'], 'c'],
      ['Avantis (USB)', null, null, ['avantis'], 'c'], ['dLive (via card)', null, null, ['dlive'], 'c'], ['ZEDi-10 / ZEDi-10FX', null, null, ['zedi'], 'c']],
    'Yamaha': [['TF1 / TF3 / TF5 (USB)', 34, 34, ['yamaha tf', 'tf series'], 'c'], ['DM3 (USB)', 18, 18, ['dm3'], 'c'], ['DM7 (USB)', null, null, ['dm7'], 'c'], ['MG10XU', 2, 2, ['mg-xu', 'mg10xu'], 'c'],
      ['AG03MK2', null, null, ['ag03'], 'c'], ['AG06MK2', null, null, ['ag06'], 'c'], ['CL / QL / Rivage (via Dante)', null, null, ['dante'], 'd']],
    'Soundcraft': [['Ui24R (USB)', null, null, ['ui24'], 'c'], ['Signature 12 MTK', null, null, ['signature 12'], 'c'], ['Signature 22 MTK', null, null, ['signature 22'], 'c'], ['Si Impact (USB)', null, null, ['si impact'], 'c']],
    'Mackie': [['Onyx Producer 2·2', 2, 2, ['onyx producer']], ['Onyx Artist 1·2', null, null, ['onyx artist']], ['ProFX10v3', null, null, ['profx'], 'c'], ['DL32S (USB)', null, null, ['dl32s'], 'c']],
    'DiGiCo': [['UB MADI', 48, 48, ['ub madi'], 'c']],
    'Audinate': [['Dante Virtual Soundcard', null, null, ['dante virtual'], 'd'], ['Dante AVIO USB', 2, 2, ['avio'], 'd']],
    'Lewitt': [['CONNECT 2', null, null]],
    'RØDE': [['RØDECaster Pro II', null, null, ['rodecaster'], 'c'], ['AI-1', null, null, ['ai-1']]]
  };
  const interfaces = [];
  for (const [maker, list] of Object.entries(IF)) for (const [model, ins, outs, extra = [], flag] of list) {
    const base = model.toLowerCase().replace(/\s*\(.*\)\s*/g, '').trim();
    interfaces.push({ id: slug(maker + ' ' + model), maker, model, ins, outs, match: [base, ...extra], console: flag === 'c', network: flag === 'd', verified: false });
  }
  // the development and test interface carries its full, tested profile
  Object.assign(interfaces.find(x => x.id === 'focusrite-scarlett-2i2'), {
    rates: [44100, 48000, 88200, 96000, 192000], match: ['scarlett 2i2', '2i2'],
    inputs: ['In 1 (Mic/Line/Inst)', 'In 2 (Mic/Line/Inst)'], outputs: ['Out 1 (L)', 'Out 2 (R)'],
    roles: { reference: 0, mic: 1, phantomOnMic: true }, verified: true,
    note: { en: 'Development and test interface. Input 1 = console reference (line). Input 2 = measurement mic (48 V on).',
            ar: 'كرت التطوير والاختبار. المدخل 1 = الإشارة المرجعية من الميكسر (Line). المدخل 2 = مايكروفون القياس (48V مفعّل).' } });
  interfaces.push({ id: 'builtin', maker: '—', model: 'Built-in audio (laptop)', ins: null, outs: null, match: ['built-in', 'realtek', 'macbook'], verified: false,
    note: { en: 'For rough checks only: built-in inputs have no phantom power and an unknown frequency response.', ar: 'للفحص التقريبي فقط: المداخل المدمجة بلا تغذية فانتوم واستجابتها الترددية غير معروفة.' } });
  interfaces.push({ id: 'generic', maker: '—', model: 'Generic (any interface the OS recognises)', ins: null, outs: null, match: [], verified: true });

  // [model, connection, phantom / supply, note key]   connection: analog | usb | iepe (needs IEPE/CCP constant-current supply) | class1/2 = sound level meter grade
  const MIC = {
    'Behringer': [['ECM8000', 'analog', '15–48 V']],
    'dbx': [['RTA-M', 'analog', '48 V']],
    'Audix': [['TM1', 'analog', '48 V'], ['TM1 Plus', 'analog', '48 V']],
    'Earthworks': [['M23', 'analog', '48 V'], ['M23R', 'analog', '48 V'], ['M30', 'analog', '48 V'], ['M50', 'analog', '48 V']],
    'Beyerdynamic': [['MM1', 'analog', '48 V']],
    'iSEMcon': [['EMX-7150', 'analog', '48 V']],
    'Sonarworks': [['XREF 20', 'analog', '48 V']],
    'DPA': [['4007', 'analog', '48 V']],
    'Dayton Audio': [['EMM-6', 'analog', '48 V'], ['UMM-6', 'usb', '—']],
    'miniDSP': [['UMIK-1', 'usb', '—'], ['UMIK-2', 'usb', '—']],
    'PreSonus': [['PRM1', 'analog', '48 V']],
    'Superlux': [['ECM999', 'analog', '9–52 V']],
    't.bone': [['MM-1', 'analog', '48 V']],
    'Audiomatica (CLIO)': [['MIC-01', 'analog', 'CLIO preamp'], ['MIC-02', 'analog', 'CLIO preamp']],
    'NTi Audio': [['M2010', 'analog', '48 V'], ['M2211', 'analog', '48 V'], ['M2230', 'analog', '48 V']],
    'Brüel & Kjær': [['4189 (with preamp)', 'iepe', 'IEPE / CCP'], ['4190 (with preamp)', 'iepe', '200 V polarisation + preamp']],
    'GRAS': [['46AE', 'iepe', 'IEPE / CCP'], ['46AQ', 'iepe', 'IEPE / CCP']],
    'PCB Piezotronics': [['378B02', 'iepe', 'IEPE / CCP']]
  };
  const mics = [];
  for (const [maker, list] of Object.entries(MIC)) for (const [model, type, phantom] of list)
    mics.push({ id: slug(maker + ' ' + model), maker, model, type, phantom, sens_dBV: null, verified: false });
  Object.assign(mics.find(x => x.id === 'behringer-ecm8000'), { range: '15 Hz – 20 kHz',
    note: { en: 'Low-cost omni. Unit-to-unit variation is large: load an individual calibration file for accurate high-frequency readings, and calibrate SPL with an acoustic calibrator.',
            ar: 'مايكروفون أومني منخفض الكلفة. الفروقات بين قطعة وأخرى كبيرة، لذلك حمّل ملف معايرة خاصاً بمايكروفونك للحصول على قراءات دقيقة في الترددات العالية، وعاير مستوى SPL بجهاز معايرة صوتي.' } });
  const iepeNote = { en: 'Needs an IEPE / CCP constant-current supply or conditioning amplifier; it cannot be plugged into a standard XLR mic input.',
                     ar: 'يحتاج إلى مغذّي تيار ثابت IEPE / CCP أو مضخم تهيئة، ولا يمكن توصيله مباشرة بمدخل مايكروفون XLR عادي.' };
  const usbNote = { en: 'USB microphone: it appears as its own audio input. Use it for single-channel measurements (RTA, SPL); a transfer function needs the reference on the same clock, so use an XLR mic for that.',
                    ar: 'مايكروفون USB: يظهر كمدخل صوت مستقل. استخدمه للقياسات أحادية القناة (RTA وSPL)؛ أما دالة النقل فتحتاج المرجع على نفس الساعة، فاستخدم لها مايكروفون XLR.' };
  mics.forEach(m => { if (m.type === 'iepe') m.note = iepeNote; if (m.type === 'usb') m.note = usbNote; });

  window.MEEZAN_LIB = { interfaces, mics };
})();
