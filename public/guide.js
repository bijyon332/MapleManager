/* =========================================================
 *  Guide（サイドバーの Information）
 *  左に検索とアプリの一覧、右に選んだアプリの説明とスクショ。何も選んでいないときは「何ができるの？」の一覧。
 *  上部バーのタブは Apps／Basics／FAQ。URL は #guide/<アプリのキー>・#guide/basics・#guide/faq で、
 *  各アプリの上部バーの「使い方」（script.js の openGuide）からも、そのアプリの説明に直接来る。
 *  スクショは public/assets/guide/。画面を大きく変えたら撮り直してここの文も直す。
 *  アプリを足したり改名したりしたら APPS_GUIDE も直す。
 * ========================================================= */

const guide = {
    SHOT_DATE: '2026年12月25日',

    // key は script.js の APPS のキー（「開く」ボタンと、今使えない印の確認に使う）。
    APPS_GUIDE: [
        { group: 'Information', icon: 'info', apps: [
            { key: 'updates', name: 'Journal', one: 'GMS と KMS のアップデート告知の和訳と、Bijyon が書いたコラムを、回ごとに読めます。和訳は手動で載せているので、すべての告知があるわけではありません。',
              steps: ['上のヘッダーの「GMS」「KMS」で地域を選び、一覧から読みたい回を押すと、その回の和訳が開きます。',
                      '少し離れた「Column」には、Bijyon が調べたことや検証したことを置いています。',
                      '上の目次の項目を押すとその節へ移動し、各節の見出し右の「↑ 目次へ」で目次に戻れます。',
                      '回のページ右上の「リンクをコピー」で、その回だけを開くリンクをコピーできます。Discord に貼ると、タイトルと画像付きで表示されます。',
                      '回のページ左上の「← GMS の一覧へ」（KMS・Column の回ならそれぞれの一覧）か、ヘッダーのボタンで一覧に戻ります。過去の回も残っています。'] },
            { key: 'guide', name: 'Guide', one: 'このページです。各アプリの使い方をまとめています。',
              steps: ['左の一覧でアプリを選ぶと、使い方とスクショが出ます。「開く」でそのアプリを開けます。',
                      '左上の検索は、全アプリの説明・基本の操作・よくある質問をまとめて探します。スペースで区切ると、全部を含む所だけに絞ります。',
                      'ヘッダーの右の「使い方」を押すと、そのアプリの説明が開きます。'] },
        ] },
        { group: 'Event', icon: 'party-popper', apps: [
            { key: 'quanah', name: 'Quanah Tools', one: 'Event World: Quanah の装備「Libae\'s Supercharged」6部位のスキルラインとジュエルを登録して、スキルの合計レベル・目標ラインまでの残り・ジュエルのステータス・ジュエル強化の残り素材を出します。手持ちのピースから目標に合う組み合わせも探せます。装備の強化（スターフォース・潜在）にかかる Quanah Crystal の残りと進み、ダンジョン Battlesim のプログラム図鑑と、狩場（Proving Fields）にパーティーのスキル範囲を置いて見る地図、6次スキル（HEXA）の進捗の記録・予測も付いています。',
              steps: ['「Gear」で部位ごとに [Hologram] スキルライン（最大3つ）を選び、「＋ ソケット」でジュエルの色と Lv、能力を入れます。プリズマティックジュエルはスキルかステータスを2行選べます。',
                      '右の列に、スキルごとの合計 Lv（装備＋ジュエル。藍色が装備、ピンクがジュエル）と、ジュエルで増えるステータスの合計が出ます。装備のラインは1スキル Lv.3 まで、ジュエル込みの上限（Master Level）は Lv.8 です。',
                      '右の列の「目標ライン」は、スキルごとに何ライン積みたいかの目標です。初期値は isophi の 3L Set Solver の最適配分（Dimensional Leap・Registry・White Hole・攻撃力＆魔力が各3、ジョブ攻撃5種が各1、クリティカルダメージが1、合計18）で、「−」「＋」で変えたり、下の欄でスキルを足したりできます（0 にするとその行が消えます）。「Job Attack Skills (Total)」を足すと、ジョブ攻撃5種をまとめて数えます。下の「クリダメ・ボスダメはどちらでもよい」にチェックすると、Critical Damage Enhancement と Boss Damage Enhancement の目標を合わせて1行にし、どちらのラインでも埋まったと数えます（判定とセットソルバーの両方）。',
                      '装備の各スキルラインは、目標に対して色が付きます。緑（寄与）は目標を満たすのに使われているライン、赤（超過）は目標の数を超えた分、灰（対象外）は目標にないスキルです。数える順は、プリズマティックジュエルの分が先で、次に 帽子→マント→服（上）→服（下）→手袋→靴 の順です。部位名の横の「寄与 x/y」が0本の部位は、左に赤い線が付きます。',
                      '「Pieces」には、装備していない手持ちのピースを部位ごとに「＋ ピース」で登録します（1つの装備に同じスキルは付かないので、装備管理と同じく、同じピースの他の行で選んだスキルは選択肢に出ません）。自分で持っているピースには「自前」にチェックを付けます。右の「セットソルバー」が、各部位から1つずつ選んで目標ラインに一致する組み合わせ（なければ一番近いもの）を、「自前のみ」（チェックしたピースだけ）と「全部」の2通りで出します。選ぶ基準は、まずジョブ攻撃5種（Warrior・Magician・Bowman・Thief・Pirate Attack Skill）がそれぞれ1ライン以上あること、次に目標ラインがいちばん多く埋まること、最後に目標を超えるラインが少ないことの順です。各組み合わせの「ジョブ攻撃」の欄で、揃った種類が緑、足りない種類が取り消し線で出ます。右下の目標ラインは、上のボタンで選んだ方の組み合わせでの達成状況です。',
                      '各ピースには判定が付きます。「自前で採用」（藍）は自前のみの組み合わせ、「全部で採用」（緑）は全部の組み合わせに入っているピースで、両方に入っていれば2つ並びます。組み合わせの見出しも同じ色です。「候補」は組み合わせで足りないスキルを含むので取っておくピースです。目標やピースを変えると付け直します。',
                      'Gear の右の列の「ジュエルの Lv をまとめて変える」で Lv を押すと、装着中のジュエルを全部その Lv にします（空きソケットはそのまま）。',
                      '「Jewels」で、Lv.5 までに要る素材の残りを、全体・色別・装備ごとに見られます。素材は同じ色のジュエルだけ使え、足りない分を Dust で買う量（カラー 500、プリズマティック 3,000）も出ます。',
                      '「Enhance」は、装備の強化にかかる Quanah Crystal（Inspector\'s Mapae は Mapae Fragment）が残りいくつ要るかを、装備1つ＝1行で出します。Libae\'s Supercharged の8部位（Lv160、30★まで）、持ち帰る装備（スライムリング＝Guardian Angel Ring・漆黒一式・Eternal 一式・補助武器、22★まで。補助武器は★がなく潜在だけで、Lv は入力欄で選びます）、Inspector\'s Mapae（22★まで）が最初から並んでいます。持ち帰る装備は 入力欄の「この行を消す」で消せ、下の「行を足す」で戻したり、「その他」で名前・部位・Lv を入れて足したりできます。Libae\'s Supercharged の見出しを押して畳むと、畳んでいる間は合計に入れません（Libae を強化し終えたあと用）。',
                      '表は結果だけで、行を押すとその装備の入力欄が開きます（もう一度押すか「閉じる」で閉じます）。入力欄で「今の★」と「目標の★」（17★・22★・30★ のボタンでも選べます）を入れると、残りの Crystal の期待値と、★の進み（0★から目標までの期待値のうち、今の★までで済んだ割合）が出ます。潜在は「潜在のゴール」（メイン2L・ユニ／メイン2L・レジェ／3L（オール含み）／33%以上）を選び、届いたら「ゴールに届いた」にチェックします。途中まで進むということはないので、届くまではレアからゴールまでの平均の回数（ブライトキューブと同じ確率）×1回 20 Crystal を満額で数えます（行の顔ぶれは Upgrade Priority と同じで、武器・補助は攻撃%をメイン、ボスをオールとして数え（ボスは3行そろいません）、エンブレムは攻撃%だけです。ゴールの名前も部位に合わせて「攻撃2L・レジェ」「3L（ボス含み）」のように変わります。33%以上はメインとオールの合計で、メイン・オール・メインも含みます。エンブレムは攻撃3L と同じなので 33%以上は出しません）。Mitra\'s Rage は★がないので潜在だけです（Total Control は★も数えます）。炎（Bonus Stats）は割高なので数えません。',
                      '右の「残り」が全部の合計（★・潜在・Mapae が破壊したときの復元 100 Crystal）で、「手持ち」に今の Crystal と欠片を入れると足りない数と、狩りの時給（1時間に手に入る Crystal、20,000 まで入れられます）で何時間分かが出ます。「進み」は、ゴールまでに要る Crystal 全体（★は 0★から目標まで、潜在はレアからゴールまでの期待値）のうち、今の★まで・届いた潜在の分が何%かです。下にスターフォース・潜在・Mapae の内訳が出ます。潜在はゴールに届いたときに満額で進みます。「ジュエル」には Jewels タブの Lv.5 までの残りの素材と Dust が出ます。',
                      '「破壊防止」で、15〜21★の★ごとにどの強化モードで叩くかを選べます（装備と Mapae で別々）。標準・M2・M3・防止の順に値段が上がって破壊が減り、防止は破壊しません（18★からは成功率も下がります）。各欄の下に、そのモードの破壊率が出ます。「最安」で 0→22★ の期待値が一番安くなる組み合わせにします。ここは共通の設定で、装備ごとに変えたいときは行を押して開く入力欄の「破壊防止」で★ごとに選びます（変えた装備は★の欄に「個別」と出て、「共通に戻す」で戻ります）。',
                      '★の1回の値段は masonym.dev の Quanah Calculators の式（0〜14★は 10・20・30、15★からは装備の Lv と★で上がる）にモードの倍率を掛けたもので、確率は通常のスターフォースと同じ（スターキャッチ込み、破壊したら 12〜20★に戻る）です。「★1回の値段と期待値」で★ごとの値段・成功率・破壊率・期待値を見られ、ゲームで見た値段を入れるとその値で計算し直します（Lv ごと）。「設定」で潜在の1回の値段とサンデーの破壊率30%減を変えられます。',
                      '「Battle Sim」は、ダンジョン Battlesim で手に入るプログラム全46種の図鑑です。上にフュージョン（Overclocked Fusion）の取る順番、条件付きで取ってもいい組み合わせ（Buffer Overflow・Inspector\'s Stamp ＋ Dependency Injection）、帰還に使う Return Protocol、分類（取る＝優先度 高・低（低の中に Simulation W の注釈枠）／状況次第＝職次第・高速周回用・その他／取ってはいけない／マイナス効果）ごとのアイコン一覧があり、アイコンの下は系統（火力・ホログラム強化・使用型など）で、赤い ! は取る前の注意です。アイコンを押すとそのプログラムの説明に移ります。下の欄で名前や効果を検索したり、分類で絞り込んだりできます。分類は Bijyon の判断、各カードのガイド欄は Shapaz さんのガイド動画、アイコンと効果は GMS クライアントから抽出したデータです。',
                      '「Maps」は、Quanah の狩場 Proving Fields 全9マップを原寸の縮尺で出し、パーティー（最大3人）のスキル範囲を1つずつ置いて見られます。左の「パーティー」で1〜3人目の職業を選ぶと、その人のキャラとスキルのアイコンが並びます。アイコンを選んでマップをクリックすると、クリックした所の真下の足場に置かれ、足元を基準に前・後ろ・上・下にどこまで届くかが枠で出ます（色は人ごと）。キャラのアイコンを選ぶと立ち位置の目印を置けます。「共通」には Sol Janus: Dawn（設置、Lv で大きさが変わる）・Dusk、Erda Fountain と、蝉（はしごにつかまってアイテムだけ拾う人。置くと近くのはしご・ロープに寄ります）があります。「向き」は次に置くものの向きで、置いたあとは下の表の向きのボタンで変えられます。右クリックでいちばん近いものを消し、表の × や「全部消す」でも消せます。Triumph Feather・Soul Seeker・Peck のように敵を追いかけて攻撃するスキルは、当たり判定ではなく敵を探す範囲を点線で描きます。「5次まで」と「VI」で6次強化の前後を切り替え、右上の「50%」「100%」で拡大できます。マップの赤い線が足場とはしご・ロープ、四角がモンスターの当たり判定です。スキル範囲は GMS v.270 のクライアントデータ（Lethe・Evan・Sol Janus: Dawn は maplebuild.kr の KMS の値）、マップは maplemaps.net の画像です。',
                      '「6th Job」では、上部バーの右でダッシュボードのキャラを選び、日付と6次スキルの Lv を入れて「記録する」を押すと、その日の進捗として残ります。入力欄はそのキャラの HEXA Tracker の今の Lv から始まり、記録すると HEXA Tracker の Lv も一番新しい記録に合わせて更新されます（記録も HEXA Tracker のキャラのデータに入ります）。緑の +数字は前回の記録から上がった Lv です。ソルヤヌスは最終ダメージがないので初期状態では集計に入りませんが、行の右端のチェックを入れると欠片・HEXA%（とペース）に入れます（HEXA Tracker の同じチェックと共通、最終ダメージと振り順には入れません）。同じ日付の記録は1件にまとめ、記録一覧の「編集」で直したり、ゴミ箱で消したりできます（「編集」で日付を変えると記録の日付が移ります）。',
                      '右の「予測と振り順」は、開始日までの直近7日間の平均で1日あたりに使った欠片を出し（記録のない日は前後の記録を直線で結んで埋めてから平均します。開始日を最初の記録より前（6次を始めた日など）にすると、開始日を欠片0として最初の記録まで日割りで埋め、全部の記録を使います）、そのペースで終了日まで進んだときの欠片・HEXA%・最終ダメージ、Order Map の上限（目標値まで／Lv30 まで）まで振り終わる完了予定日と、どのスキルが何日に何 Lv になるか（振り順）を出します。振り順は KMS（MapleScouter）の順（HEXA Tracker の Order Map を KMS にしたときと同じ）で、上限・討伐時間・CT・AS0 の設定も同じです。開始日を記録のある日の後にずらすと、それより後の記録は使わずに予測するので、記録と予測の線を見比べられます。「強化順マップを開く」で HEXA Tracker の Order Map（効率順・マス・タイムライン）をその場で開けます。',
                      '強化コストが変わったら、「Jewels」の下の「強化コストの設定」で直せます。「Reference」にスキル・ジュエルの仕様と出典をまとめています。'],
              shots: [['14-libae-gear', '装備管理。左が6部位のスキルラインとジュエル（ラインの色は目標に対する判定）、右がスキルの合計 Lv と目標ライン'],
                      ['18-libae-pieces', '所有ピース。左が部位ごとの手持ちのピース、右がセットソルバーの組み合わせと、その組み合わせでの目標ライン'],
                      ['19-libae-battlesim', 'バトルシム。フュージョンの取る順番、帰還用の Return Protocol、分類ごとのプログラム一覧'],
                      ['22-quanah-enhance', 'Enhance。左が装備ごとの今の★→目標の★・潜在のゴール・残りの Crystal（行を押すと入力欄が開く）、右が合計・手持ちとの差・進み'],
                      ['21-quanah-maps', 'Maps。左で狩場とパーティーの職業・スキルを選び、右のマップをクリックした所にスキル範囲を置く。下の表は置いたものと届く距離'],
                      ['20-quanah-hexa', '6次進捗。左が日付ごとの6次スキルの Lv の入力と記録一覧、右が終了日までの予測と、Order Map の順で振ったときの振り順']],
              tip: '入力（装備・ジュエル設定・目標ライン・所有ピース）はこのブラウザに保存されます。別の端末に移すときは、Gear・Pieces・Jewels のヘッダーの右にある「データ」で JSON を保存して、移した先で読み込みます。全部の初期化も同じ所です。本家アプリで書き出した JSON も読み込めます。Enhance の入力もこのブラウザに保存されますが、この JSON には入らないので、サイドバー下の Backup で移します。6次進捗の記録は HEXA Tracker のデータと一緒に保存され、記録一覧の「JSON 保存」「読み込み」でキャラごとに移せます。スキルの効果は PTS（10/29〜11/1）時点の情報です。' },
            { key: 'ultima', name: 'Ultima EXP Plan', one: 'ミッション・ウルティマの期間（11/11〜2/9）に、イベントのバフとパス・補給報告の報酬込みで、アカウントのキャラがいつどの Lv になるかを計算します。',
              steps: ['使い方は EXP Simulator の「Account Plan」と同じです。初めて開いたときは、アカウント計画の中身（選んだキャラ・やること・持ち物）を写して始めます。ここで変えてもアカウント計画は変わりません。',
                      '「パスと補給報告」で、チャレンジャーパス・モメンタムパス・モメンタムパス PLUS それぞれ、買うものを押し、受け取るキャラを選びます（モメンタムの2つは KMS の実績からの見込みです）。無料分は買わなくても入ります。補給報告（毎日のログイン）と Specter Blast（12/15 まで週1回、上級EXP交換券 3,000 枚分）は無料で、受け取るキャラだけ選びます。',
                      'もらった上級EXP交換券・農場チケット・秘薬・サウナ券は、もらった日からそのキャラが使います（農場は入れる Lv になったら、秘薬は上限 Lv から逆算した Lv で、交換券はもらった日に、サウナ券はアカウントの1日のサウナ時間の空きで）。',
                      '開始日を今日にしたときは、それより前に届いた分は使い終わった扱いになります。まだ使っていないものがあれば、パスの行の「受け取り済み」で品目ごとに「未使用」の数を選ぶと、開始日に足して計算します。',
                      'ウルティマのバフ（エテリオン・レリックと特殊訓練）と Sunny Sunday のモンパは最初から入っています。EXP Simulator のイベントバフ一覧の分も足すときは「イベントバフ一覧の分も足す」を押します（ウルティマの分を読み込んでいると二重になります）。',
                      '目標 Lv を入れたキャラは、右の「パスと狩りの時間で変わる到達日」で、5の倍数の Lv ごとに、パスの組み合わせ（1種・2種・3種）を買うと無料だけのときより何日早く届くかと、1日の狩りの時間を変えたときの到達日を見られます。',
                      'Challenger の欄の下の「クアナに移すキャラ」でキャラを1体選び、デイリー・週課をやる上限（Lv か日付）を決めると、そのキャラは上限に届いた日で計算を止めます。次の日からは「後を継ぐキャラ」（この計画の中だけの仮のキャラ）が同じデイリー・モンパ・MPE・エピダン・週課を引き継ぎます。後を継ぐキャラの Lv・バーニング・狩り・目標はそこで入れます。',
                      '右の下の表で、週ごとのバフと受け取りを確認できます。「前提」に受け取りの日付や計算の決めごとをまとめています。'],
              shots: [['16-ultima-exp-plan', 'パスを買ったときの計画。左上がパス、右が期日の Lv と推移']],
              tip: 'チャレンジャーパス・補給報告・Specter Blast・バフは GMS v.272 のパッチノートによります。モメンタムパス・PLUS は KMS からの見込みで、GMS で分かったら直します。狩りに乗る EXP（EXPパスの +20% など）は、狩りの「EXP +%」に入れてください。' },
        ] },
        { group: 'Tools', icon: 'wrench', apps: [
            { key: 'planner', name: 'Character Manager', one: '自分のキャラを登録して、週ボス・月ボスの消し込みと今週の獲得メルをまとめて管理します。',
              steps: ['Dashboard の最後にある「キャラを追加」でキャラを追加します。キャラ名を入れるとランキングから Lv・職業を取ってきます。',
                      'カード左の立ち絵を押すと「キャラを編集」が出るので、行くボスの難易度と人数を選びます。結晶価格と獲得メルは自動で計算されます。',
                      'Arthur のレンタル装備を借りるなら、同じ画面の <b>RENTAL</b> 列で借りる装備のアイコンを押します。1回目のレンタル費（メル）が週の獲得メルから引かれます。週リセットをまたいで借りたときは「週跨ぎ」にチェックすると半額で引きます。',
                      '週ボスを回ったら、カードの週ボス欄をクリックすると<b>まとめて消し込み</b>できます（COMPLETE 表示。もう一度押すと戻せます）。月ボスも同じです。',
                      '画面右上に、ワールドごとの今週の合計メルと結晶数（上限180個）が出ます。',
                      'カードの並びは、Characters の表の右上「Dashboard の並び」で「獲得メル順／この表の順」を切り替えます。表の順は、# 列の取っ手をドラッグして決めます（「Lv順」「職業順」で一度に並べ直すこともできます）。',
                      'カード下の帯から、そのキャラの <b>HEXA</b>（HEXA Tracker）・<b>UPGRADE</b>（Upgrade Priority）・<b>SCOUTER</b>・<b>SYMBOL</b>（Symbol Planner）を直接開けます。'],
              shots: [['01-character-manager', 'Dashboard。1キャラ1枚のカードで、右上が獲得メル、ボスアイコンが今週の予定']],
              tip: '「System」では結晶の上限やサーバー名を変えられます。' },
            { key: 'hexa', name: 'HEXA Tracker', one: 'HEXAスキルの今のレベルを記録して、残りの欠片（フラグメント）と「次にどれを上げると一番伸びるか」を出します。',
              steps: ['Character Manager のカードの「HEXA」から開くと、そのキャラの記録になります。',
                      '「Progress」で各スキルの今のレベルと目標のレベルを入れます。ゲーム画面のスクショからも読み取れます。右端の「含める」を外したスキルは、欠片・エルダ・最終ダメージのどの合計にも入りません。「火力計算外」と出るスキルは最終ダメージが増えないので、レベルの記録だけできます。',
                      'ソルヤヌスは最終ダメージがないので、初期状態では集計に入りません。行の右端のチェックを入れると、そのキャラだけ欠片・ソルエルダの必要数に足します（最終ダメージと強化順には入れません）。',
                      '「Order Map」で、今の進捗から強化の手順が並びます（マス表示・タイムライン表示も可）。上の「データ」で GMS と KMS を切り替えられます。KMS（最初はこちら）は MapleScouter（KMS）の振り順どおりで、ダメージは1回ごとの伸び（その時点から何%伸びるか）を未強化から掛け合わせた値です。GMS は gms-upgrade-tracker の GMS の係数で「最終ダメージ / 消費リソース」が大きい順に並べます（「並べ替え」も使えます）。2つは別々のデータで、混ぜていません。必要な欠片・エルダはどちらも GMS の値です。',
                      '3rd Skill Core（2026-12-16 実装）も、ほかのスキルと同じく GMS は gms-upgrade-tracker、KMS は MapleScouter の値で計算します。',
                      'Order Map の「討伐時間」で戦闘の長さ（30秒〜390秒）を選ぶと、アセント（ボス1体3回まで）と、「CT・AS」タブでCTを選んだスキル（1分・2分・6分、オリジンは最初から6分）の伸びを短い戦闘に合わせて順番を組み直します。同じタブで「AS0」を押したスキルは、GMS だけの攻撃速度0段階で打つ回数が増える分として伸びを +10% にして組み直します。どちらも順番だけに使い、表示のダメージは元の値のままです。',
                      'KMS の振り順がないシア・エレルライトは、いつも GMS の順です。',
                      'Order Map では、同じスキルが続くレベルは1行（1マス）にまとめています。「上限」は、Progress で決めた目標値で止めるか、全部を Lv.30 まで並べるかの切り替えです。',
                      'タイムラインは、未強化からの順番をスキルごとの行に並べた図です。横が使った欠片、帯の幅がその一手の消費量、帯の数字が上げた後の Lv です。図の上をドラッグすると、その時点の各スキルの Lv と消費量が下に出ます。バーの白い目印を押すと今の進捗に、緑の % を押すとその割合に届く位置に移ります。',
                      '実際に上げたら、効率順の右端の ✓ かマスのクリックで、そのLvが進捗入力に入ります（間違えたら上の「取り消す」）。',
                      '「Curve」では、欠片をどれだけ入れると最終ダメージがどこまで伸びるかをグラフで見られます。「分岐点」は、1レベルの効率が全体の平均まで落ちる所です。Lv.10・20・30 は必要数が跳ね上がるので、前後の数レベルをまとめて比べています。',
                      'サイドバーの HEXA Tracker を開くと職業の一覧（Tracker）が出ます。キャラに紐付かない、職業ごとの試し書きです。上の「Ranking」では、職業ごとの効率ランキング（コスパの良い職）を見られます。行を押すとその職業が開きます。'],
              shots: [['02-hexa-character', 'キャラごとの Order Map。上から順に上げると効率が良い'],
                      ['03-hexa-ranking', '職業別の HEXA 効率ランキング']] },
            { key: 'gear', name: 'Upgrade Priority', one: '今の装備から「次に何を強化するのが一番お得か」を、メルあたりの伸びが大きい順に並べます。',
              steps: ['Character Manager のカードの「UPGRADE」から開くと、そのキャラの装備として保存されます（サイドバーから開くとキャラに紐付かない仮入力）。',
                      '部位ごとにスターフォース・潜在・転生の今の状態を入れます。<b>ゲーム画面のスクショ</b>を貼り付けると装備のツールチップを読み取れます。',
                      '右の一覧に、強化候補が効率の良い順に出ます。計算から外したい部位はチェックを外します。'],
              shots: [['04-upgrade-priority', '左で装備を入れ、右に伸ばす順番が出る']],
              tip: 'スコア重みと設定は装備の下に畳んであり、見出しを押すと開きます。「キューブはブライト固定」をオンにすると、潜在はブライトキューブだけで計算します。' },
            { key: 'scouter', name: 'Scouter', one: 'MapleScouter と同じ換算主ステ（HEXA換算）とボスカットを、キャラごとに保存して見られます。',
              steps: ['Character Manager のカードの「SCOUTER」から開きます（サイドバーの Scouter はキャラに紐付かない仮入力）。',
                      '「Input」でステータス画面の数値を入れます。<b>スクショ読み取り</b>・<b>ライブ読み取り</b>で、ゲーム画面から自動で読み込めます。空欄は「まだ入れていない」、0 は「0 と入れた」の意味です（計算ではどちらも 0）。',
                      'ゲーム内の値は MapleScouter の前提の状態で読みます。秘薬・外部バフ・ギルドスキルはなし、リンクスキルは装着（スタックなし）、シードリングは装着、召喚獣（ソル・ヘカテなど）は On、コンバットオーダーズ・シャープアイズは使用、ソウルゲージは初期化、ファミリアは召喚。ボス戦で使うバフは「バフアイテム」で選びます。',
                      '「計算する」を押すと「Result」に切り替わり、HEXA換算とボスカット表が出ます。マスはボスごとの到達率と判定（ソロ余裕・ソロ可・パーティー可 など）です。％は MapleScouter のボスカット（そのボスに必要な火力）に対する今の火力で、100% 前後がソロの最低ライン。レベル・フォース不足も入っています。',
                      'ボスカット表の「PT」はパーティ前提のボスで、人数ごとの目安を出します。「推測」は MapleScouter に GMS の値が無いボス（ベローナ）で、KMS の値から推し量ったものです。500% を超えた難易度は「500%超」とだけ出し、その難易度が無いマスは空けています。',
                      '計算と実際の手応えがずれる職業は、ボスカット表の上の「EXスウ ソロ」に倒した時間を秒数で（例 10分30秒なら 630）入れると、その比で全ボスの％を補正します（EXスウ 100% = 制限時間の 20分として計算。11/11 のボス20分化より前に入れた時間は、20分基準に 3分の2 で換算されます）。補正は再計算しても残り、「実測補正」のトグルでオン・オフできます。',
                      'ボスカット表は「画像をコピー」「画像を保存」で、Discord にそのまま貼れる画像にできます。',
                      '「Quick」は Lv・フォース・シンボルと EXスウのソロタイム（秒）だけで、全ボスのボスカットをその場で出します。EXスウのタイムから火力を逆算した目安で、計算元が対応していない職業（シア・エレルライト）でも使えます。',
                      '「Hyper Stat」で、ボス相手のダメージが一番伸びるハイパーステータスの振り方を計算できます。クリティカル率は右の「クリティカル率に振る Lv」で自分で決め、その分を差し引いた残りのポイントで計算します（ボス防御率は 380%）。ダメージにかからない項目（一般モンスターダメージ・獲得経験値・アーケインフォースなど）は、固定しない限り 0 にします。所持ポイントは Lv から出します。先に「Input」で「計算する」をしておくと、計算元のスペック効率（職業のスキルの防御率無視なども込み）で選びます。',
                      '「HEXA Stat」で、今のHEXAステータスの種類と Lv を入れて「HEXAステを計算する」を押すと、Lv はそのまま種類だけ選び直すなら各枠に何を入れると一番伸びるかが出ます。先に「Input」で「計算する」をしておくと、計算元のスペック効率で選びます。'],
              shots: [['05-scouter-bosscut', '結果タブ。左が HEXA換算、右がボスカット表'],
                      ['06-scouter-hyper', 'ハイパー最適化タブ。今のレベルを入れて「ハイパーを計算する」。クリティカル率は右の条件で Lv を決める'],
                      ['12-scouter-hexastat', 'HEXAステ最適化タブ。今の種類と Lv を入れて「HEXAステを計算する」と、右の列に各枠のおすすめが出る']],
              tip: '計算は kinokohub（MapleScouter 互換の換算）に GMS・Heroic の補正を足した推定値です。MapleScouter との差はおおむね ±0.5%。' },
            { key: 'ptscouter', name: 'Party Scouter', one: '3人PTで倒したボス1体の討伐時間から、同じ3人でほかのボスを倒すと約何分かかるかを出します。',
              steps: ['左で倒したボスと難易度を選び、3人での討伐時間を秒数で入れます（例 10分30秒なら 630）。',
                      'PT の Lv・アーケインフォース・オーセンティックフォースを入れます。3人の中で一番低い人の値を入れてください。',
                      '右の表に、ボスごとの推定討伐時間が出ます。入れたボスは藍の枠です。制限時間を超えるものは「時間切れ」になります。',
                      '表のマスを押すと、そのボスを基準にできます（時間はそのマスの推定値が入るので、実際のタイムに直して使います）。'],
              shots: [['13-party-scouter', '左に3人PTのタイム、右にほかのボスの推定討伐時間']],
              tip: 'Scouter のボスカットを3人分にした目安です。3人とも同じ火力とみなし、職業ごとの差やシンボルは入れていません。制限時間は 11/11 のアップデートから20分（それまでは30分）で数えます。' },
            { key: 'exp', name: 'EXP Simulator', one: 'デイリー・モンパ・エピダンなどで、いつどの Lv になるかを計算します。アカウント全体の経験値の割り振りも組めます。',
              steps: ['上の「Character」で、1キャラの Lv・やること・持ち物から、目標 Lv に届く日と日ごとの伸びを出します。',
                      '「Account Plan」で、Character Manager のキャラから育てるキャラを選び、キャラごとにデイリー・モンパ・MPE・エピダン・農場チケット・秘薬・上級EXP交換券を割り振ります（交換券は Lv260 から、初日に使います）。狩り（1時間の討伐数・1日の時間・ステータス画面の経験値 +N%）、トレジャーハンター（1日に開ける箱の数、10箱まで。Lv260 から、1箱は自分の Lv の敵 10,773 体分の期待値（エスペシア1:その他9、昇級は推定確率）、EXP のバフは乗らない）と放置マップ（VIP サウナ、アカウント共有の時間と1日に使う時間、最大8時間）も足せます。右に期日の Lv と推移が出ます。',
                      'キャラの欄は畳んであり、入れた内容が1行の要約で並びます。行を押すと入力欄が開きます。まとめて開け閉めするときは、サーバー名の右の「全部開く」を押します。',
                      '目標 Lv と狩りの「体/時」を入れたキャラは、右の下の「狩りの時間で変わる到達日」で、1日の狩りの時間（0〜8時間）ごとに 5 の倍数の Lv と目標に届く日を比べられます。',
                      'デイリーの地域・エピダンなど、ワールドやアカウントで1回しか受け取れないものは、ほかのキャラが選ぶと選べなくなり、代わりに担当のキャラの名前が出ます。Kronos と Challenger は上で切り替えます。',
                      '「Event Buffs」に、モンパ+50% のような期間つきのイベントを入れると、計算に反映されます。重なった期間は足し算です。「共有用にコピー」で一覧を Discord に貼り、受け取った人は「読み込み」で取り込めます。'],
              shots: [['15-exp-simulator', 'アカウント計画。左でキャラごとにやることを選び、右に期日の Lv と推移']],
              tip: '計画とイベントバフはそのブラウザに保存されます。秘薬は全部使い切って上限 Lv になるように、上限 Lv から本数分さかのぼった Lv で使い始めます。' },
            { key: 'symbol', name: 'Symbol Planner', one: 'アーケイン・オーセンティックシンボルの今の Lv から、デイリー・週課・イベントで毎日貯めると、いつ最大になるかを出します。',
              steps: ['Character Manager のカードの「SYMBOL」から開くと、そのキャラの分として保存されます（サイドバーから開くとキャラに紐付かない仮入力。キャラの Lv も自分で入れます）。',
                      'シンボルごとに今の Lv と経験値を入れます。デイリー・週課（アーケインのみ、月曜リセット）はオン・オフと1日・1週の個数を変えられます。キャラの Lv が届かない地域は数えません。',
                      'その日のデイリーや今週の週課をもう済ませたときは、上の「デイリー済み」「週課済み」をオンにします。',
                      '各シンボルが最大になる日と残りの個数・メルが出ます。右上の「この日の時点の Lv を見る」で日付を選ぶと、その日の Lv とフォースになります。全部が最大になる日とフォースの伸びは、ヘッダーの右に出ます。',
                      '「Timeline」に、Lv が上がる日を日付順に並べます。その日にどのシンボルが何 Lv になるかと、その時点のアーケインフォース・オーセンティックフォース・シンボル Lv の合計が分かります。',
                      '上の「Events」に、対象（シンボル1つ、またはアーケイン・オーセンティック・グランドオーセンティックの全部）と量、「1日ごと」か開始日に「1回」かと期間を入れると、全キャラの計算に足されます。「共有用にコピー」で一覧を Discord に貼り、受け取った人は「読み込み」で取り込めます。'],
              shots: [['17-symbol-planner', '進捗。シンボルごとに今の Lv と経験値を入れると、最大になる日と残りが出る']],
              tip: '次に開いたときは、前に入れた日からデイリー・週課をやった前提で今日まで進めた値が出ます。違っていたら今の値に直してください。1日・1週の量の初期値はアーケインがデイリー40／週課240、セルニウムが30、ほかは15です。' },
            { key: 'familiar', name: 'Familiar Badges', one: 'ファミリアバッジに要るファミリアのチェックリストです。集めたいバッジを選ぶと必要なファミリアが並び、取ったものをチェックで消していけます。バッジ10個でファミリアの3枠目が開きます。',
              steps: ['左のバッジの一覧から、集めたいバッジを押して選びます（もう一度押すと外れます）。名前の横はファミリアのモンスターの Lv の範囲、下はバッジの効果、右は集めた数です。',
                      '右に、選んだバッジに要るファミリアがモンスターの Lv 順に並びます。取ったファミリアを押すとチェックが付いて消えます。間違えたときは上の「取り消す」か、「取ったものも表示」をオンにしてもう一度押します。「全取り消し」で全部のチェックを外せます（直後なら「取り消す」で戻せます）。',
                      '同じファミリアが要るバッジ（Snail は Starter と Beach など）は、1回のチェックで両方に付きます。',
                      'ゲームでもう完成しているバッジは、選んでから「全部チェック」を押すと完了にできます。ヘッダーの右に、残りのファミリアの数と、完成したバッジの数（10個で3枠目）が出ます。'],
              shots: [['23-familiar-badges', '左でバッジを選ぶと、右に要るファミリアが並ぶ。押すとチェックが付いて消える']],
              tip: 'バッジと必要なファミリアは GMS v.270 のゲームデータから取ったものです。記録はこのブラウザに1つだけ（キャラごとには分けていません）。' },
            { key: 'cheatsheet', name: 'Cheat Sheet', one: 'ボスの入場レベル・必要フォース、レベル差やフォース差での与ダメ、シンボル、結晶価格、オートキューブの停止条件をまとめた早見表です。',
              steps: ['サイドバーから開くだけです。見たい表までスクロールします。'],
              shots: [['07-cheat-sheet', 'ボスの入場条件と必要フォース、レベル差の与ダメ']] },
            { key: 'kmsvideos', name: 'KMS Videos', one: 'KMS の職業ごとに YouTube の検索リンクを並べたページです。最新パッチ後の動画を探すのに使えます。',
              steps: ['上の日付で「この日以降」の動画に絞れます。キーワードも足せます。',
                      '職業名を押すと、その条件で YouTube の検索結果が開きます。'],
              shots: [['08-kms-videos', '職業ごとの検索リンク']] },
        ] },
        { group: 'Monitoring', icon: 'trending-up', apps: [
            { key: 'ranks', name: 'EXP Tracker', one: '登録したキャラの経験値を毎日自動で取って、伸び方を表で見られます。',
              steps: ['「名簿から追加」で Community Members のキャラを追加します。キャラ名で検索して足すこともできます。',
                      '「Leaderboard」で昨日の獲得EXP・7日平均・14日平均などを比べられます。',
                      '「Trend」でキャラごとのグラフと、次の Lv や目標 Lv に届く日の予想を見られます。',
                      '経験値は Nexon 公式ランキングから1日1回（日本時間1時以降に開いたとき）自動で取り、このブラウザに貯めます。'],
              shots: [['09-exp-tracker', 'リーダーボード。キャラごとの日次EXPと平均、到達予想']] },
        ] },
        { group: 'Community', icon: 'users', apps: [
            { key: 'scheduler', name: 'Party Builder', one: '週ボスの参加希望を集めて、難易度ごとに PT を組んで公開します。みんなで同じデータを見ます。',
              steps: ['「Members」で自分のキャラと、行きたいボス・難易度（参加希望）を登録します。',
                      '「Builder」で、希望を出しているキャラを PT の枠にドラッグして編成します（編成担当向け）。カードを押して選び、PT の「ここに追加」でも入ります。名前の左の線は、藍がメイン、灰がサブです。難しい難易度から先に組むと取りこぼしが減ります。ソロ・サブキャラで行く人は「ソロもしくはサブキャラ」へ。',
                      '「Dashboard」で、自分が入っている PT と全体の編成を確認できます。「画像で出力」や、いちばん下の「Discord用のテキスト」で、Discord にも貼れます。',
                      '黄色の帯に、行き先が決まっていない人と、参加希望をまだ出していない人が出ます。「Discord用にコピー」で、声かけ用の名前の一覧になります。',
                      '「行き先が決まっていない人」に出るのはメインキャラだけで、難易度はその人が希望した中で一番難しいものです。名前を押すと、その人を選んだ状態で「Builder」が開きます。',
                      'シーズン名の変更と、データの書き出し・読み込みは、ヘッダーの右の「データ」にあります。',
                      'ボスの名前は英語です。日本語名は、ボスの絵や名前にマウスを乗せると出ます。'],
              shots: [['10-party-builder', 'Dashboard。上が自分の所属PT、下が全体の編成']] },
            { key: 'community', name: 'Community Members', one: 'メンバーとキャラの名簿です。Party Builder・EXP Tracker・Character Manager がこの名簿を使います。',
              steps: ['「メンバー追加」で表示名を入れて登録します。',
                      'キャラ名を入れると、Lv・職業を自動で取ってきます。メインキャラには MAIN を付けます。',
                      '上のタブで「Roster」「Characters」「Guilds」「Unassigned」を切り替えられます。',
                      '名簿の書き出し・読み込みは、ヘッダーの右の「データ」にあります。'],
              shots: [['11-community-members', '名簿。メンバーごとにキャラが並ぶ']] },
        ] },
    ],

    BASICS: [
        '左のサイドバーでアプリを切り替えます。下の「Collapse」でアイコンだけに畳めます。',
        'アプリの中の画面切り替え（例: Dashboard / Characters / System）は上のヘッダーにあります。ヘッダーの右には、そのアプリで一番見たい数字が出ます（画面が狭いときは減ります）。',
        '開いているアプリは URL に出ます（例: …/#hexa）。その URL を送れば、そのアプリを直接開けます。',
        'キャラや装備の入力は<b>そのブラウザに保存</b>されます（別の PC やスマホとは共有されません）。PT 編成と名簿だけはみんなで共有です。',
        '自分のブラウザだけのデータは、消した直後に画面の下に出る「戻す」で元に戻せます（約7秒）。みんなで共有するデータは、消す前に確認が出ます。',
        'サイドバー下の「Backup」で、このブラウザのデータを全部1つのファイルに書き出せます。別の PC やブラウザでそのファイルを読み込むと、同じデータになります（読み込んだ先のデータはファイルの中身に置き換わります）。',
        'サイドバーで名前の右に △ が付いているアプリは、今うまく使えない状態です。マウスを乗せると理由が出ます。',
    ],

    FAQ: [
        ['別の PC やスマホでも同じデータを見たい', 'キャラ・装備・HEXA などの入力はブラウザごとの保存です。共有されるのは Party Builder と Community Members だけです。PC を移るときは、サイドバー下の「Backup」で書き出したファイルを、新しい PC の「Backup」で読み込んでください。'],
        ['開発中（DEV）のアプリは？', 'サイドバー下の DEV 欄は作りかけのツールです。使えますが、内容は変わることがあります。'],
        ['要望・不具合は？', 'Discord のチャンネルまでどうぞ。'],
    ],

    root: null,
    TABS: ['basics', 'faq'],
    page: '',      // '' = 一覧、アプリのキー、'basics'、'faq'
    q: '',

    init(rootId, sub) {
        this.root = document.getElementById(rootId);
        this.root.innerHTML = `
            <div class="gd">
                <aside class="mm-face gd-side">
                    <div class="mm-sec">
                        <label class="input input-sm w-full"><i data-lucide="search" class="w-3.5 h-3.5 text-base-content/40"></i>
                            <input type="search" placeholder="使い方を検索" aria-label="Guide の中を検索" autocomplete="off"></label>
                    </div>
                    <nav class="mm-sec gd-index" aria-label="アプリの一覧"></nav>
                </aside>
                <div class="gd-main"></div>
            </div>`;
        const input = this.root.querySelector('input[type="search"]');
        input.addEventListener('input', () => { this.q = input.value; this.renderMain(); });
        this.root.addEventListener('click', (ev) => {
            const a = ev.target.closest('[data-page]');
            if (!a) return;
            ev.preventDefault();
            this.q = input.value = '';
            this.go(a.dataset.page, a.dataset.hit);
        });
        document.querySelectorAll('#guide-nav [data-tab]').forEach(b => b.addEventListener('click', () => {
            this.q = input.value = '';
            this.go(b.dataset.tab === 'apps' ? '' : b.dataset.tab);
        }));
        this.route(sub);
    },

    apps() { return this.APPS_GUIDE.flatMap(g => g.apps); },

    // URL の #guide/ より後ろの画面にする。知らない名前は一覧。
    route(sub) {
        const key = String(sub || '');
        this.page = this.TABS.includes(key) || this.apps().some(a => a.key === key) ? key : '';
        this.q = this.root.querySelector('input[type="search"]').value = '';
        this.render();
    },
    subpath() { return this.page; },

    // hit は検索から来たときの、その画面の中の何番目の項目か（そこまで送って一瞬光らせる）
    go(page, hit) {
        this.page = page;
        this.render();
        const url = app.appUrl('guide');
        if (url !== location.pathname + location.search + location.hash) history.pushState(null, '', url);
        const el = hit != null && this.root.querySelector(`[data-item="${hit}"]`);
        if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('is-hit'); }
    },

    unavailable(key) {
        const entry = window.app && app.APPS && app.APPS[key];
        return entry && entry.unavailable;
    },

    render() {
        const tab = this.TABS.includes(this.page) ? this.page : 'apps';
        document.querySelectorAll('#guide-nav [data-tab]').forEach(b => b.classList.toggle('tab-active', b.dataset.tab === tab));
        this.renderMain();
        const main = this.root.closest('main');
        if (main) main.scrollTop = 0;
    },

    renderIndex() {
        // 検索中は右が結果に替わるので、一覧のどれも「いまここ」にしない
        const at = this.norm(this.q).trim() ? null : this.page;
        this.root.querySelector('.gd-index').innerHTML =
            `<a href="#guide" data-page="" ${at === '' ? 'aria-current="page"' : ''}>何ができるの？</a>`
            + this.APPS_GUIDE.map(g => `<h3>${g.group}</h3>` + g.apps.map(a =>
                `<a href="#guide/${a.key}" data-page="${a.key}" ${at === a.key ? 'aria-current="page"' : ''}>${a.name}</a>`).join('')).join('');
    },

    renderMain() {
        this.renderIndex();
        const a = this.apps().find(x => x.key === this.page);
        this.root.querySelector('.gd-main').innerHTML = this.norm(this.q).trim() ? this.resultsHTML()
            : a ? this.appHTML(a) : this.page === 'basics' ? this.basicsHTML() : this.page === 'faq' ? this.faqHTML() : this.listHTML();
        if (window.lucide) lucide.createIcons();
    },

    listHTML() {
        return `<div class="mm-face"><div class="mm-sec">
            <div class="mm-sec-h"><h3>何ができるの？</h3><span>ブラウザで開くだけで使えます（ログイン不要）</span></div>
            <table class="gd-list"><tbody>${this.APPS_GUIDE.map(g => g.apps.map((a, i) => `
                <tr class="${i === 0 ? 'is-first' : ''}">
                    ${i === 0 ? `<th rowspan="${g.apps.length}"><span><i data-lucide="${g.icon}" class="w-3.5 h-3.5"></i>${g.group}</span></th>` : ''}
                    <td><a href="#guide/${a.key}" data-page="${a.key}">${a.name}</a>${this.unavailable(a.key) ? '<span class="text-warning ml-1" title="今うまく使えません">△</span>' : ''}</td>
                    <td>${a.one}</td>
                </tr>`).join('')).join('')}</tbody></table>
        </div></div>`;
    },

    appHTML(a) {
        const warn = this.unavailable(a.key);
        const shots = a.shots || [];
        return `<div class="mm-face gd-app ${shots.length ? 'has-shots' : ''}">
            <div class="mm-sec gd-head">
                <h3>${a.name}</h3>
                ${a.key === 'guide' ? '' : `<button type="button" class="btn btn-sm btn-primary" onclick="app.switchApp('${a.key}')"><i data-lucide="arrow-up-right" class="w-3.5 h-3.5"></i>開く</button>`}
                <p>${a.one}</p>
                ${warn ? `<div class="mm-warn">今うまく使えません: ${warn}</div>` : ''}
            </div>
            <div class="mm-sec">
                <div class="mm-sec-h"><h3>使い方</h3></div>
                <ol class="gd-ol">${a.steps.map((t, i) => `<li data-item="${i}">${t}</li>`).join('')}</ol>
                ${a.tip ? `<p class="gd-tip" data-item="tip"><i data-lucide="lightbulb" class="w-4 h-4"></i><span>${a.tip}</span></p>` : ''}
            </div>
            ${shots.length ? `<div class="mm-sec gd-shots">
                <div class="mm-sec-h"><h3>画面</h3><span>${this.SHOT_DATE}時点。キャラとメンバーは仮のものです。押すと大きく開きます</span></div>
                ${shots.map(([f, cap]) => `<figure><a href="assets/guide/${f}.jpg" target="_blank" rel="noopener"><img src="assets/guide/${f}.jpg" alt="${cap}" loading="lazy"></a><figcaption>${cap}</figcaption></figure>`).join('')}
            </div>` : ''}
        </div>`;
    },

    basicsHTML() {
        return `<div class="mm-face"><div class="mm-sec"><div class="mm-sec-h"><h3>基本の操作</h3></div>
            <ul class="gd-ol is-ul">${this.BASICS.map((t, i) => `<li data-item="${i}">${t}</li>`).join('')}</ul></div></div>`;
    },

    faqHTML() {
        return `<div class="mm-face"><div class="mm-sec"><div class="mm-sec-h"><h3>よくある質問</h3></div>
            <dl class="gd-faq">${this.FAQ.map(([q, a], i) => `<div data-item="${i}"><dt>${q}</dt><dd>${a}</dd></div>`).join('')}</dl></div></div>`;
    },

    // ---- 検索 -------------------------------------------------------------
    // 全角・半角、大文字・小文字、ひらがな・カタカナの違いは無視する。1文字ずつ置き換えるので、
    // 元の文と位置がずれず、見つけた所をそのまま光らせられる。
    norm(t) {
        return Array.from(String(t), c => {
            const n = c.normalize('NFKC').toLowerCase();
            const k = n.length === 1 ? n : c;
            return k >= 'ぁ' && k <= 'ゖ' ? String.fromCharCode(k.charCodeAt(0) + 0x60) : k;
        }).join('');
    },
    plain(html) { const d = document.createElement('div'); d.innerHTML = html; return d.textContent; },
    esc(t) { return t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); },

    mark(text, words) {
        const n = this.norm(text), on = new Array(text.length).fill(false);
        words.forEach(w => { for (let i = n.indexOf(w); i >= 0; i = n.indexOf(w, i + 1)) on.fill(true, i, i + w.length); });
        let out = '';
        for (let i = 0; i < text.length;) {
            let j = i; while (j < text.length && on[j] === on[i]) j++;
            out += on[i] ? `<mark>${this.esc(text.slice(i, j))}</mark>` : this.esc(text.slice(i, j));
            i = j;
        }
        return out;
    },

    resultsHTML() {
        const words = this.norm(this.q).split(/\s+/).filter(Boolean);
        const has = (t) => { const n = this.norm(t); return words.every(w => n.includes(w)); };
        const groups = [
            ...this.apps().map(a => ({ page: a.key, name: a.name, items: [
                [null, this.plain(a.one)], ...a.steps.map((t, i) => [i, this.plain(t)]), ...(a.tip ? [['tip', this.plain(a.tip)]] : [])] })),
            { page: 'basics', name: '基本の操作', items: this.BASICS.map((t, i) => [i, this.plain(t)]) },
            { page: 'faq', name: 'よくある質問', items: this.FAQ.map(([q, a], i) => [i, `${q} ${this.plain(a)}`]) },
        // アプリの名前だけで当たったときは、その説明の1行目を出す
        ].map(g => ({ ...g, hits: g.items.filter(([, t]) => has(t)), byName: has(g.name) }))
            .map(g => ({ ...g, hits: g.hits.length || !g.byName ? g.hits : g.items.slice(0, 1) }))
            .filter(g => g.hits.length)
            .sort((a, b) => b.byName - a.byName);
        const n = groups.reduce((s, g) => s + g.hits.length, 0);
        return `<div class="mm-face"><div class="mm-sec">
            <div class="mm-sec-h"><h3>検索結果</h3><span>${n ? `${groups.length}か所のページ・${n}件` : '見つかりません。短い言葉や、別の書き方で試してください'}</span></div>
            ${groups.map(g => `<section class="gd-res"><h4><a href="#guide/${g.page}" data-page="${g.page}">${this.mark(g.name, words)}</a></h4>
                <ul>${g.hits.map(([i, t]) => `<li><a href="#guide/${g.page}" data-page="${g.page}" ${i == null ? '' : `data-hit="${i}"`}>${this.mark(t, words)}</a></li>`).join('')}</ul></section>`).join('')}
        </div></div>`;
    },
};
