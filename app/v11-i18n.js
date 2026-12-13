// Meezan 1.1 – 3D views and loudspeaker dispersion
Object.assign(window.I18N.en, {
  navSpk: 'Speaker dispersion', spTitle: 'Speaker dispersion (3D)', spLead: 'How a loudspeaker spreads its sound in every direction, by frequency. The model comes from the nominal coverage and feeds the room: coverage map, critical distance and Q.',
  no3d: 'This device cannot show 3D (WebGL is off).', v3dHint: 'Drag to turn · wheel or pinch to zoom · double-click to reset · arrow keys',
  spHcut: 'Horizontal (seen from above)', spVcut: 'Vertical (seen from the side)', spType: 'Speaker type', spBand: 'Frequency band',
  spBwH: 'Horizontal −6 dB', spBwV: 'Vertical −6 dB', spDI: 'Directivity index', spUse: 'Use in the room (Q and speaker type)',
  spNote: 'A model from nominal coverage, not a measurement. Use the manufacturer data or a polar measurement for design decisions.',
  spScale: 'Level scale', spFront: 'Audience', spUp: 'Up', spUsed: 'Room updated: Q = {q}',
  spk_pt90x60: 'Point source 90° × 60°', spk_pt60x40: 'Point source 60° × 40° (long throw)', spk_pt120x60: 'Wide 120° × 60° (front fill / wedge)', spk_col: 'Column 120° × 20°', spk_line: 'Line array element 100° × 10°', spk_sub: 'Subwoofer (omni)', spk_subc: 'Cardioid subwoofer',
  rm3d: '3D view', rm3dLayer: 'What the floor shows', ly_cov: 'Coverage', ly_bass: 'Sub bass', ly_mode: 'Room mode', ly_none: 'Nothing',
  lyl_cov: 'direct sound from the mains', lyl_bass: 'bass relative to the average', lyl_mode: 'pressure: − blue · + red',
  lyd_cov: 'Direct sound at ear height from the main speakers: inverse square law and each speaker\'s dispersion, aimed at the centre line. Powers are added, so there are no interference stripes.',
  lyd_bass: 'Bass from all subs at one frequency, each with its delay and polarity: room modes indoors, free field outdoors. Bands of red and blue between sub stacks are the "power alley".',
  lyd_mode: 'Pressure of one room mode at ear height. Red and blue swing in opposite phase; the dark lines are nulls, where this frequency disappears.',
  lyd_none: 'Only the room, the speakers and the seats.', rmBassF: 'Frequency', rm3dSpkNote: 'Speaker positions, types, sub delay and polarity are set in Plan & seats.',
  rmCsd: 'Waterfall: decay over time by frequency', rmCsdOld: 'This measurement was saved before the waterfall existed: save it again to see it in 3D.',
  rgSpg2d: 'Spectrogram', rgSpg3d: '3D waterfall', rgWf: 'Live waterfall: a ring grows as a ridge that stays', rgNow: 'now'
});
Object.assign(window.I18N.ar, {
  navSpk: 'تشتت السماعة', spTitle: 'تشتت السماعة (مجسّم)', spLead: 'كيف تنشر السماعة صوتها في كل الاتجاهات حسب التردد. النموذج مبني على التغطية الاسمية، ويغذّي صفحة القاعة: خريطة التغطية والمسافة الحرجة ومعامل Q.',
  no3d: 'هذا الجهاز لا يعرض المجسّمات (WebGL معطّل).', v3dHint: 'اسحب للتدوير · العجلة أو إصبعان للتكبير · نقرتان للعودة · الأسهم',
  spHcut: 'أفقي (من الأعلى)', spVcut: 'عمودي (من الجانب)', spType: 'نوع السماعة', spBand: 'نطاق التردد',
  spBwH: 'التغطية الأفقية −6 dB', spBwV: 'التغطية العمودية −6 dB', spDI: 'مؤشر التوجيه', spUse: 'استخدامها في القاعة (Q ونوع السماعة)',
  spNote: 'نموذج من التغطية الاسمية وليس قياساً. اعتمد بيانات المصنّع أو قياس التشتت في قرارات التصميم.',
  spScale: 'مقياس المستوى', spFront: 'الجمهور', spUp: 'أعلى', spUsed: 'حُدّثت القاعة: Q = {q}',
  spk_pt90x60: 'سماعة نقطية 90° × 60°', spk_pt60x40: 'سماعة نقطية 60° × 40° (مدى بعيد)', spk_pt120x60: 'عريضة 120° × 60° (سماعة أمامية أو مونيتور)', spk_col: 'سماعة عمودية 120° × 20°', spk_line: 'عنصر Line Array ‏100° × 10°', spk_sub: 'ساب (كل الاتجاهات)', spk_subc: 'ساب كارديويد',
  rm3d: 'مجسّم', rm3dLayer: 'ما تعرضه الأرضية', ly_cov: 'التغطية', ly_bass: 'جهير الساب', ly_mode: 'نمط رنيني', ly_none: 'لا شيء',
  lyl_cov: 'الصوت المباشر من السماعات الرئيسية', lyl_bass: 'الجهير نسبةً إلى المتوسط', lyl_mode: 'الضغط: − أزرق · + أحمر',
  lyd_cov: 'الصوت المباشر على ارتفاع الأذن من السماعات الرئيسية: قانون التربيع العكسي وتشتت كل سماعة، موجّهة نحو خط المنتصف. تُجمع الطاقات، فلا تظهر خطوط التداخل.',
  lyd_bass: 'جهير كل السابات عند تردد واحد، كل ساب بتأخيره وقطبيته: الأنماط الرنينية داخل القاعة، والمجال الحر في المكان المفتوح. الأشرطة الحمراء والزرقاء بين أكوام الساب هي «ممر الطاقة».',
  lyd_mode: 'ضغط نمط رنيني واحد على ارتفاع الأذن. الأحمر والأزرق يتأرجحان بطورين متعاكسين، والخطوط الداكنة مواقع الإلغاء التي يختفي فيها هذا التردد.',
  lyd_none: 'القاعة والسماعات والمقاعد فقط.', rmBassF: 'التردد', rm3dSpkNote: 'مواقع السماعات وأنواعها وتأخير الساب وقطبيته تُضبط في «المخطط والمقاعد».',
  rmCsd: 'الشلال: تلاشي الصوت عبر الزمن لكل تردد', rmCsdOld: 'حُفظ هذا القياس قبل إضافة الشلال: احفظه من جديد لرؤيته مجسّماً.',
  rgSpg2d: 'المخطط الطيفي', rgSpg3d: 'شلال مجسّم', rgWf: 'شلال حي: الرنين يظهر كحافة ترتفع وتبقى', rgNow: 'الآن'
});
Object.assign(window.I18N.en, {
  trFull: 'Eight traces are stored. Delete the oldest ("{n}") to make room?', trAvg: 'Average', trAvgTag: 'avg',
  avgBtn: 'Average the shown traces', avgNote: 'Spatial average: measure several seats, show them, then average. Power average of level; phase is left out.',
  avgGrid: 'These traces use different FFT sizes or smoothing, so they cannot be averaged. Measure them with the same settings.',
  eqTitle: 'EQ suggestions', eqFor: 'Based on trace', eqNeedTgt: 'Pick a target curve above to get EQ suggestions.', eqNeedTr: 'Store a trace (better: several seats, then average) to get EQ suggestions.',
  eqType: 'Type', eqFreq: 'Frequency', eqGain: 'Gain', eqCut: 'Cut', eqBoost: 'Boost', eqBefore: 'Error before', eqAfter: 'Error after',
  eqCopy: 'Copy the settings', eqNone: 'The response is already within the tolerance of the target: no EQ needed.',
  eqNarrow: 'Narrow dip at {f} Hz: not boosted. A dip this narrow is usually a cancellation (timing, placement or a reflection), so EQ would only waste headroom.',
  eqNote1: 'This is one seat. EQ made from a single position fixes that seat and can harm the rest: average several seats first.',
  eqNoteAvg: 'Made from a spatial average: these are the changes that help the whole audience area. Apply them, then measure again.'
});
Object.assign(window.I18N.ar, {
  trFull: 'المحفوظ ثمانية منحنيات. هل نحذف الأقدم ("{n}") لإفساح المكان؟', trAvg: 'المتوسط', trAvgTag: 'متوسط',
  avgBtn: 'متوسط المنحنيات الظاهرة', avgNote: 'المتوسط المكاني: قِس عدة مقاعد، أظهرها، ثم خذ المتوسط. متوسط قدرة للمستوى، والطور لا يُحسب.',
  avgGrid: 'هذه المنحنيات بأحجام FFT أو تنعيم مختلف، فلا يمكن حساب متوسطها. قِسها بالإعدادات نفسها.',
  eqTitle: 'اقتراحات المعادل (EQ)', eqFor: 'بناءً على المنحنى', eqNeedTgt: 'اختر منحنى هدف في الأعلى لتظهر اقتراحات المعادل.', eqNeedTr: 'احفظ منحنى (والأفضل عدة مقاعد ثم المتوسط) لتظهر اقتراحات المعادل.',
  eqType: 'النوع', eqFreq: 'التردد', eqGain: 'الكسب', eqCut: 'خفض', eqBoost: 'رفع', eqBefore: 'الخطأ قبل', eqAfter: 'الخطأ بعد',
  eqCopy: 'نسخ الإعدادات', eqNone: 'الاستجابة ضمن هامش الهدف أصلاً: لا حاجة إلى معادل.',
  eqNarrow: 'انخفاض ضيق عند {f} Hz لم يُرفع. الانخفاض بهذا الضيق غالباً إلغاء (توقيت أو موضع أو انعكاس)، والمعادل هنا يضيّع الهامش فقط.',
  eqNote1: 'هذا مقعد واحد. المعادل المبني على موضع واحد يصلح ذلك المقعد وقد يضر بالباقي: خذ متوسط عدة مقاعد أولاً.',
  eqNoteAvg: 'مبني على متوسط مكاني: هذه تعديلات تفيد منطقة الجمهور كلها. طبّقها ثم قِس من جديد.'
});
Object.assign(window.I18N.en, {
  stiTitle: 'Speech intelligibility (STI)', stiSp: 'Speech level at the listener (dBA)', stiNz: 'Background noise (dBA)', stiTh: 'Pass limit (STI)',
  stiMean: 'Mean STI', stiLow: 'Lowest seat', stiCatL: 'IEC category', stiCatS: 'Cat.', stiWhere: 'Measurement', stiQual: 'Rating', stiRes: 'Result',
  stiPass: 'Pass', stiFail: 'Below limit', stiPred: 'Predicted from the room data (reverberant field)',
  stiOld: 'Measured before STI was added: import or save this IR again.',
  stiQ_exc: 'Excellent', stiQ_good: 'Good', stiQ_fair: 'Fair', stiQ_poor: 'Poor', stiQ_bad: 'Bad',
  stiNote: 'Indirect STI from the measured impulse response (IEC 60268-16). The mic is not calibrated, so type the real speech and noise levels measured with a sound level meter: the result depends on them. Usual limits: 0.50 for voice alarm and PA, 0.60 for lecture rooms and classrooms.',
  stiTheory: 'STI asks how much of the slow loudness changes of speech (0.63 to 12.5 per second, in 7 octave bands) still reach the listener. Reverberation fills the gaps between syllables, and noise covers the quiet parts. Both make these changes smaller. Meezan computes this loss (the modulation transfer function) from the impulse response for each band, then adds the effect of your speech and noise levels, of loud low bands masking higher ones, and of the hearing threshold. 0 means no speech gets through; 1 means perfect.'
});
Object.assign(window.I18N.ar, {
  stiTitle: 'وضوح الكلام (STI)', stiSp: 'مستوى الكلام عند المستمع (dBA)', stiNz: 'ضجيج الخلفية (dBA)', stiTh: 'حد النجاح (STI)',
  stiMean: 'متوسط STI', stiLow: 'أضعف مقعد', stiCatL: 'فئة IEC', stiCatS: 'الفئة', stiWhere: 'القياس', stiQual: 'التقدير', stiRes: 'النتيجة',
  stiPass: 'ناجح', stiFail: 'دون الحد', stiPred: 'متوقع من بيانات القاعة (المجال المرتد)',
  stiOld: 'قيس قبل إضافة STI: استورد هذه الاستجابة النبضية أو احفظها من جديد.',
  stiQ_exc: 'ممتاز', stiQ_good: 'جيد', stiQ_fair: 'مقبول', stiQ_poor: 'ضعيف', stiQ_bad: 'سيئ',
  stiNote: 'STI غير مباشر من الاستجابة النبضية المقاسة (IEC 60268-16). المايك غير معايَر، فأدخل مستويي الكلام والضجيج الحقيقيين المقاسين بجهاز قياس مستوى الصوت؛ النتيجة تعتمد عليهما. الحدود المعتادة: 0.50 لأنظمة الإنذار الصوتي والإذاعة، و0.60 لقاعات المحاضرات والصفوف.',
  stiTheory: 'يسأل STI: كم يبقى من تغيّرات شدة الكلام البطيئة (من 0.63 إلى 12.5 مرة في الثانية، في 7 نطاقات أوكتاف) عندما يصل الصوت إلى المستمع؟ الارتداد يملأ الفراغات بين المقاطع، والضجيج يغطي الأجزاء الهادئة، وكلاهما يقلل هذه التغيرات. يحسب ميزان هذا الفقد (دالة نقل التعديل) من الاستجابة النبضية لكل نطاق، ثم يضيف أثر مستوى الكلام والضجيج، وحجب النطاقات المنخفضة العالية للأعلى منها، وعتبة السمع. القيمة 0 تعني أن الكلام لا يصل، و1 تعني وضوحاً تاماً.'
});
