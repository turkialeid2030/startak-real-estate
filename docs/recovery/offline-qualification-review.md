# مراجعة محلية للعينة السعودية ومقارنة النماذج

شغّل الأمر من نسخة مراجعة نظيفة. أبقِ ملف الإدخال في بيئة مخولة خارج المستودع. لا ترسل المستندات أو الأسماء أو أسرار الوصول إلى GitHub. تقرأ الأداة JSON من الإدخال القياسي بحد 16 ميبيبايت. لا تحتاج إلى اتصال بمزود.

```sh
git rev-parse HEAD
node tools/offline-qualification-review.cjs < "$LOCAL_REVIEW_FILE"
```

يجب أن يطابق الحقل `revision` معرّف الالتزام الكامل الذي أُنتجت عليه البيانات فعلًا. لا تعد تسمية نتائج إصدار سابق. يوضح [الاختبار](../../tests/valuation/offline-qualification-review.test.js) بنية الإدخال بأمثلة مصطنعة لا يصلح إرسالها كأدلة.

## العينة السعودية Q02

استخدم `mode=Q02` مع `asOf` و`registration` و`validationPolicy` و`observations` وكائني `replayPlan` و`replayRecord` الصادرين عن وظائف [C51](../../src/replay/historical-replay-readiness.js). يتطلب [C56](../../src/replay/saudi-historical-cohort.js) تسجيل البروتوكول والفصل الزمني وعينة معايرة وعينة محجوبة. تربط الأداة كل ملاحظة بحالتها ودليل المقارنة وتاريخها ونتيجة النظام. تطابق إحالة المقاييس المسبقة مرجع البروتوكول. ترفض الأداة إعادة استخدام العقار أو المشروع أو بصمة الدليل. افصل أساس القيمة وأنواع المقارنات في تشغيلات منفصلة بالريال.

تعرض النتيجة أخطاء العينة المحجوبة كنسب عشرية وعدد الشرائح غير الكافية وأسوأ مئين تسعيني للخطأ المطلق حسب المدينة ونوع الأصل. يلزم أن يتأكد المراجع المستقل من تسجيل الحدود مسبقًا ومصدر البيانات والتراخيص، حتى عند ظهور READY_FOR_EXTERNAL_REVIEW.

## مقارنة النماذج Q07

استخدم `mode=Q07` مع `batches`، وهي مصفوفة من دفعتين إلى 50 دفعة. تضم كل دفعة تشغيلات لنفس المهمة ونفس مجموعة المرشحين، من نموذجين إلى 20. استخدم [عقد المقارنة](../../src/ai/offline-model-scoring.js) وتصنيف PUBLIC_SYNTHETIC فقط. يجب أن تتطابق الإجابات المرجعية داخل الدفعة وأن تنفصل معرفات الحالات ومراجع العينات بين الدفعات.

تتضمن `thresholds` حقول `maxCostMicros` بمليونيات الدولار لجميع الدفعات لكل نموذج، و`minimumAccuracy` و`maximumBrier` بين صفر وواحد، واختياريًا `minimumPerClass` و`minimumAnsweredLowerBound`. اختَر الحدود قبل الاختبار. تسجل النتائج أسوأ دقة وأدنى حد ويلسون ومجموع التكاليف وعدد الدفعات المعلقة. لا يظهر النموذج في offlineOnly إلا إذا اجتاز كل دفعة ولم يتجاوز مجموع التكلفة الحد.

لقياس زمن الاستجابة، سجّل في كل مخرج الحقل `latencyMs` بعدد صحيح غير سالب من الملّي ثواني. إذا ورد قياس واحد أو حددت مسبقًا `thresholds.maxBatchP95LatencyMs`، ترفض الأداة أي نقص في القياسات عبر كل الدفعات والنماذج. تحسب المئين 95 بترتيب الأزمنة تصاعديًا واختيار الرتبة الناتجة عن تقريب حاصل ضرب عدد القياسات في 0.95 إلى الأعلى. تعرض أعلى مئين بين دفعات كل نموذج في `worstBatchP95LatencyMs`. تجاوز الحد في دفعة واحدة يستبعد النموذج من القائمة المحلية. تظل القياسات المبلّغ عنها بحاجة إلى تدقيق مستقل. لا تعني القيمة `latencyMeasured=false` أن زمن الاستجابة يساوي صفرًا.

رمز الخروج 2 يعني رفض المدخل أو البيئة. الصفر يعني اكتمال الحساب فقط. يبقى القرار HOLD_NOT_AUTHORIZED. لا تكتب الأداة في سجل الأدلة ولا تمنح موافقة مستقلة ولا تغيّر التوجيه الحي.

## فحص الشرائح والفئات قبل تجميع النتائج

يمكن تحديد حدين اختياريين مسبقًا ضمن validationPolicy في Q02. يقيس maxSegmentP90 المئين التسعين للخطأ المطلق النسبي في كل شريحة، ويقيس maxSegmentAbsoluteBias القيمة المطلقة لمتوسط الخطأ النسبي الموقّع في كل شريحة. يعبّر 0.1 عن 10٪. تجاوز أحد الحدين يعلّق المراجعة ولو ألغى انحياز شريحة انحياز شريحة أخرى. يحسب failedSegments الشريحة مرة واحدة ولو تجاوزت الحدين. يستمر تطبيق شرط كفاية حجم الشريحة بشكل منفصل.

في Q07 يحدد minimumClassRecall ضمن thresholds أدنى نسبة صحيحة مطلوبة من الحالات الفعلية لكل فئة في كل دفعة. يقبل القيم من صفر إلى واحد شاملًا. القيمة الافتراضية صفر تحافظ على قواعد المقارنة السابقة بما فيها تعليق الفئات المفقودة. يسجل worstClassRecall أدنى نسبة عبر الدفعات، وlowRecallBatches عدد الدفعات التي فشلت في هذا الشرط. تظل الموافقة المستقلة مطلوبة. لا تستخدم أرقام الاختبارات كعتبات اعتماد.

يحتوي segmentCounts على أعداد الشرائح المتجاوزة لحد الخطأ وحده p90Only أو الانحياز وحده biasOnly أو كليهما both. مجموعها يساوي failedSegments. لا تورد الأداة أسماء الشرائح أو معرفات العقارات. يُحسب نقص حجم العينة بصورة منفصلة وقد يتداخل مع هذه الأعداد.

يقبل حقل «أدنى نسبة إجابات صحيحة لكل فئة» في واجهة مراجعة المشروع نسبة مئوية، فتعادل 95 في الواجهة القيمة 0.95 في minimumClassRecall للأداة المحلية. يظهر اسم الفئة التي لم تستوف الحد في التشخيصات. ينطبق شرط الفئة على اجتياز فحص العينة، ويبقى ترتيب الدقة والتكلفة العام منفصلًا.

Q07 reports matchedPairs for each pair of models across disjoint batches.
The left and right IDs use lexical order even if a later batch reverses
the roster. Counts include abstentions compared with the reference label.
They do not alter per-batch holds, cost limits or independent review.

LEG-026 in src/qualification/performance-resilience.js is for local historical
replay only. Rebuild from measurements. A matching record digest does not
establish recency or independent review. Age runs from observation time,
and the preparer and reviewer must differ. Use the current
performance-resilience-qualification.js contract for new qualification work.

## Historical replay and retirement review

Run `node --test tests/historical/*.test.js` for isolated synthetic examples.
The restored paths LEG-009, 010, 022–025, 028, 029, 032, 044 and 053
are historical contracts. Do not use these paths to authorize deployment,
approve an appraisal or replace current qualification gates. LEG-009/010
use the object returned by historical-review-bridge. Its recommendation
is scoped to the in-memory case. No live deal is updated. The private
alpha replay reports historical eligibility without granting authority.
Strategic profiles are reconstructed separately from current underwriting.

Run `node tools/historical-retirement-review.cjs` to list the outstanding
scope for LEG-033–043 and related QCR requests. These references help
assign review and are not sufficient for acceptance. The browser shim
is pending owner review. The ten historical C73 staging modules remain
excluded from application source. A successful local vault test cannot
certify managed storage, identity, witness independence or disaster recovery.

Q07 groups errors into unsafeAnswers (failed to abstain), unnecessaryAbstentions
and wrongAnswered (answered an answerable case incorrectly). correctAbstentions
is included in correct. These diagnostics do not change screening policy.

## Linked historical review

The advanced saved-deals list offers Review for a building. This reads the selected
saved snapshot by ID and saved time. The current editor is unchanged. A new
recommendation exists only while that snapshot is open. Export it before leaving.
Missing decisions and mismatched records cannot be reviewed.

For authorized local analysis, pass one JSON object on stdin to
`node tools/offline-qualification-review.cjs` in a clean checkout. Set mode to
`HISTORICAL`, revision to the checkout SHA and workflow to one of the following.

| Workflow | Inputs and constraints |
| --- | --- |
| TITLE_PLOT | Supply title (C8 input) and plot (C9 input without titleSurveyVerification). Match case, property, instant and survey area in sqm. Only a ready C8 result is passed to C9. |
| STRATEGIC | Supply operatingCase including the strategic profile. The scores are analytical and do not change underwriting. |
| RELEASE | Supply integration, uatPlan, asOf and release, with optional controls. Bind C28, internal UAT and C30 to the same revision and review time. The private-alpha replay consumes the resulting blocker register. |
| QUALIFICATION | Supply security and performance inputs plus review with releaseEvidence. All use the same commit and assessment time. The engines build both qualifications before the independent release review. |

The tool emits local diagnostic summaries. The outer decision stays on hold
even if an individual historic stage returns a positive status. The report does
not authenticate records, call providers, save evidence or authorize actions.
See tests/historical for synthetic input shapes and tests/historical/saved-review.e2e.cjs
for a browser exercise using only a local server and synthetic saved records.

### Local browser review

In the advanced owner view, open **Saved deals → Review a local study or
qualification file**. Use the same HISTORICAL JSON object described above.
Choose an authorized, non-sensitive file of at most 2 MiB. The application
reads the file on this device. It shows selected fields only and discards the
review when you go back. There is no save, upload or approval action.

Use the exact 40-character source revision displayed in the panel. If the
build lacks a source revision the input is disabled. Do not relabel old
evidence to satisfy this check. Revision matching does not authenticate
evidence. HOLD_NOT_AUTHORIZED applies even when a stage is ready for review.

To run the synthetic integration test, build a clean checkout with
`STARTAK_SOURCE_COMMIT=$(git rev-parse HEAD) npm run build`. Serve dist on
127.0.0.1:4252, then run `node tests/historical/workflow-review.e2e.cjs`
with Playwright browsers installed. The test compares visible summaries
to the offline tool, covers rejected inputs and checks for HTTP requests
during review.

### Residential strategic replay

Use the explicit module `src/residential-income-acquisition/historical-strategic-review.js`
for both export and import of archived strategic operating cases. The standard
exit comparison snapshot omits this extension. The linked STRATEGIC review
rebuilds the operating case and scoped evidence records, recalculates scores
and returns no transaction authority. Run `node tests/historical/strategic.test.js`
to exercise the view, round trip, isolation, limits and unchanged exit view.

### Readiness archive boundary

Commit `30a915b65` contains the C49 and C50 tests and their matching documents,
readiness JSON and workflow definitions. Keep those files in an isolated
read-only replay tree. Never install the old workflows or use those JSON files
as current acceptance evidence. C50 runs unchanged with those fixtures.
For C49, a short universe now raises C49_DUPLICATE_OR_INCOMPLETE_SOURCE_UNIVERSE.
To exercise the noncanonical ID rejection independently, replace the last ID
instead of appending one. The original assertions are not an exact match.
Neither replay grants source rights (548) or human acceptance (549).

## إعادة اختبارات الواجهة التاريخية C41

بعد تثبيت متصفحات Playwright واعتمادات المشروع محليًا، شغّل من جذر المستودع

```sh
STARTAK_SOURCE_COMMIT=$(git rev-parse HEAD) npm run build
node node_modules/@playwright/test/cli.js test --config tests/historical/c41.config.cjs
```

يبدأ الاختبار خادمًا محليًا على المنفذ 4252 ويرفض إعادة استخدام خادم قائم. يختبر الواجهة المتقدمة بالعربية والإنجليزية على مقاسين، ويتحقق من حفظ الصفقة وإعادة تحميلها وحذفها. تستخدم الجولة الاعتيادية الخيارات المفعّلة فقط. يعيد اختبار منفصل إدخال أساس رسملة غير صالح للتحقق من حجب النتائج ثم عودتها بعد التصحيح. هذه محاكاة محلية ولا تثبت التشغيل على جهاز فعلي أو استضافة سعودية.

## اختبارات قرارات الصفقات المحفوظة والأصول

ترجع المقارنة إلى الإصدار `80f8060dc` وإلى نسخ الاختبارات المؤرشفة في سجل Git. تقتصر الحالات التالية على بيانات اختبار. يعيد مسار الانحدار الإلزامي تشغيل الملفات المستعادة تحت `tests/defects`.

| الاختبار | ما تغير عند إعادة التشغيل |
|---|---|
| C4 وC6 | أُعيد ربط واجهة الصفقة المحفوظة بمحرك المراجعة. يتطلب C4 سجلًا كاملًا ومطابقة المشروع. يتحقق الاختبار من رفض تغيير الصلاحيات قبل الحفظ وعند القراءة. بقي اختبار C6 الأصلي دون تعديل. |
| C5 | يرفض مسار الجلسة القرار السابق عند تعديل بيانات التقييم قبل الحفظ. يغطي `tests/historical/decision.test.js` القراءة والمراجعة والتصدير. |
| C8 وC9 | يتوقف تغيير حقيقة في مستند الملكية عند أول تحقق من سلامة السجل. بقي اختبار التخطيط C9 دون تعديل. |
| C10 وC11 | أُضيف نطاق السوق الصريح وعقود الإيجار المرجعية، وضُبط وقت مراجعة السياسة عند تاريخ العينة. |
| C12 وC13 | تغطي فترة مراجعة المصدر أفق التكاليف. يمتد سريان مبلغ التسوية إلى الإغلاق. يستخدم اختبار انتهاء الصلاحية صيغة الوقت المعتمدة. |
| C14 وC16 | تختبر المقارنة عرضين وتتحقق أيضًا من رفض العرض المنفرد. بقي اختبار المزاد دون تعديل. |
| C17 وC18 | أضيف نطاق الحالة والعقار وحُدّث ترتيب المراجعة وفحص سلامة المقترحات. تستخدم اختبارات المرجع المفقود قيمة فارغة صالحة في JSON كي تصل إلى قاعدة العمل. |
| C21 | حُدد السوق وجُمعت الأوزان إلى واحد لاختبار رفض منفعة مرفق مخطط بمعزل عن أخطاء الأوزان. |

عند المراجعة السابقة بقيت المقارنة الحرفية مفتوحة في C3I وC25 وC27 وC28. تحتاج تسوية مؤشرات العقار إلى مدخلات قابلة لإعادة الحساب، ويتطلب المصدر سياسة حوكمة سارية. تحذف ضوابط القياس التشغيلي الحقول غير المسموحة ولا تمنح بيانات الاختبار وحدها إثبات سلامة الخدمة الحية. لا تستعد افتراضات الثقة السابقة لاجتياز هذه الحالات.

### إعادة اختبار الحالات الأربع وفق العقود الحالية

أعيدت الحالات الأربع إلى اختبارات الانحدار ببيانات اصطناعية. تسجل النتائج حدود السلوك المتحقق منه، ولا تثبت التطابق الحرفي أو التشغيل الحي.

| الحالة | ما يختبره المسار الحالي |
|---|---|
| C3I | تُحجب القيم التاريخية عند غياب نطاق الحالة أو حزم الحساب. يفحص اختبار C3M الحساب من حزم السوق والدخل والتكلفة ويرفض المعرّفات المكررة والحزم الزائدة دون إرجاع نتائج جزئية. ما زال إثبات المصادر الأصلية مطلوبًا. |
| C25 | تُحجب الجاهزية عند نقص أدلة الحقوق. المسار الإيجابي محصور في مراجعة ما قبل الإنتاج. |
| C27 | تُحذف الحقول الخاصة وتُرفض صلاحيات الاعتماد المحقونة في الحمولة والمقاييس والملخص. سلامة بنية القياسات لا تثبت صحة الخدمة الحية. |
| C28 | يفحص التكامل نطاق الحالة والعقار وسلامة أدلة الإصدار ويمنع استنتاج الإذن بالإنتاج من نتائج تقنية. |
