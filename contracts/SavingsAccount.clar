(define-constant ERR-NOT-AUTHORIZED u401)
(define-constant ERR-INVALID-CHARITY-ID u402)
(define-constant ERR-INVALID-ALLOCATION u403)
(define-constant ERR-INSUFFICIENT-BALANCE u404)
(define-constant ERR-INVALID-AMOUNT u405)
(define-constant ERR-ALLOCATION-SUM-NOT-100 u406)
(define-constant ERR-CHARITY-NOT-FOUND u407)
(define-constant ERR-WITHDRAWAL-NOT-ALLOWED u408)
(define-constant ERR-INVALID-BUCKET u409)
(define-constant ERR-ALREADY-INITIALIZED u410)
(define-constant ERR-NOT-INITIALIZED u411)
(define-constant ERR-INVALID-PERCENTAGE u412)
(define-constant ERR-MAX-BUCKETS-EXCEEDED u413)
(define-constant ERR-INVALID-TIMESTAMP u414)
(define-constant ERR-PAUSED u415)
(define-constant ERR-INVALID-RECIPIENT u416)
(define-constant ERR-TRANSFER-FAILED u417)
(define-constant ERR-LOG-FAILED u418)
(define-constant ERR-INVALID-STATUS u419)
(define-constant ERR-MAX-CHARITIES-EXCEEDED u420)

(define-constant BUCKET-PROGRAMS "programs")
(define-constant BUCKET-OPERATIONS "operations")
(define-constant BUCKET-RESERVES "reserves")
(define-constant BUCKET-EMERGENCIES "emergencies")
(define-constant MAX-BUCKETS u10)
(define-constant MAX-CHARITIES u1000)

(define-data-var contract-owner principal tx-sender)
(define-data-var next-charity-id uint u0)
(define-data-var paused bool false)

(define-map charity-accounts
  uint
  { owner: principal,
    total-balance: uint,
    status: bool,
    creation-time: uint })

(define-map allocations
  { charity-id: uint, bucket: (string-ascii 32) }
  { percentage: uint,
    balance: uint })

(define-map withdrawal-logs
  { charity-id: uint, log-id: uint }
  { amount: uint,
    bucket: (string-ascii 32),
    recipient: principal,
    timestamp: uint,
    description: (string-utf8 256) })

(define-map deposit-logs
  { charity-id: uint, log-id: uint }
  { amount: uint,
    donor: principal,
    timestamp: uint })

(define-data-var log-counter uint u0)

(define-private (is-owner (charity-id uint))
  (is-eq tx-sender (get owner (unwrap! (map-get? charity-accounts charity-id) false))))

(define-private (validate-amount (amount uint))
  (if (> amount u0) true false))

(define-private (validate-percentage (perc uint))
  (if (and (>= perc u0) (<= perc u100)) true false))

(define-private (validate-bucket (bucket (string-ascii 32)))
  (if (or (is-eq bucket BUCKET-PROGRAMS)
          (is-eq bucket BUCKET-OPERATIONS)
          (is-eq bucket BUCKET-RESERVES)
          (is-eq bucket BUCKET-EMERGENCIES))
      true
      false))

(define-private (calculate-allocation-sum (charity-id uint) (buckets (list 10 (string-ascii 32))))
  (fold + (map (lambda (bucket) (get percentage (unwrap! (map-get? allocations {charity-id: charity-id, bucket: bucket}) u0))) buckets) u0))

(define-public (create-charity-account)
  (let ((charity-id (var-get next-charity-id)))
    (asserts! (< charity-id MAX-CHARITIES) (err ERR-MAX-CHARITIES-EXCEEDED))
    (map-set charity-accounts charity-id
      { owner: tx-sender,
        total-balance: u0,
        status: true,
        creation-time: block-height })
    (var-set next-charity-id (+ charity-id u1))
    (ok charity-id)))

(define-public (set-allocations (charity-id uint) (bucket-list (list 10 {bucket: (string-ascii 32), percentage: uint})))
  (begin
    (asserts! (is-owner charity-id) (err ERR-NOT-AUTHORIZED))
    (asserts! (not (var-get paused)) (err ERR-PAUSED))
    (asserts! (<= (len bucket-list) MAX-BUCKETS) (err ERR-MAX-BUCKETS-EXCEEDED))
    (fold (lambda (item acc)
            (let ((bucket (get bucket item)) (perc (get percentage item)))
              (asserts! (validate-bucket bucket) (err ERR-INVALID-BUCKET))
              (asserts! (validate-percentage perc) (err ERR-INVALID-PERCENTAGE))
              (map-set allocations {charity-id: charity-id, bucket: bucket}
                { percentage: perc, balance: u0 })
              (+ acc perc))) bucket-list u0)
    (asserts! (is-eq (fold + (map (lambda (item) (get percentage item)) bucket-list) u0) u100) (err ERR-ALLOCATION-SUM-NOT-100))
    (ok true)))

(define-public (deposit (charity-id uint) (amount uint))
  (begin
    (asserts! (validate-amount amount) (err ERR-INVALID-AMOUNT))
    (asserts! (is-some (map-get? charity-accounts charity-id)) (err ERR-CHARITY-NOT-FOUND))
    (asserts! (not (var-get paused)) (err ERR-PAUSED))
    (try! (stx-transfer? amount tx-sender (as-contract tx-sender)))
    (let ((current-balance (get total-balance (unwrap! (map-get? charity-accounts charity-id) (err ERR-CHARITY-NOT-FOUND)))))
      (map-set charity-accounts charity-id
        (merge (unwrap! (map-get? charity-accounts charity-id) (err ERR-CHARITY-NOT-FOUND))
          { total-balance: (+ current-balance amount) })))
    (let ((log-id (var-get log-counter)))
      (map-set deposit-logs {charity-id: charity-id, log-id: log-id}
        { amount: amount, donor: tx-sender, timestamp: block-height })
      (var-set log-counter (+ log-id u1)))
    (ok amount)))

(define-private (allocate-deposit (charity-id uint) (amount uint))
  (let ((buckets (list BUCKET-PROGRAMS BUCKET-OPERATIONS BUCKET-RESERVES BUCKET-EMERGENCIES)))
    (fold (lambda (bucket acc)
            (let ((alloc (unwrap! (map-get? allocations {charity-id: charity-id, bucket: bucket}) acc))
                  (perc (get percentage alloc))
                  (alloc-amount (/ (* amount perc) u100))
                  (current-bal (get balance alloc)))
              (map-set allocations {charity-id: charity-id, bucket: bucket}
                (merge alloc { balance: (+ current-bal alloc-amount) }))
              acc)) buckets (ok true))))

(define-public (withdraw (charity-id uint) (bucket (string-ascii 32)) (amount uint) (recipient principal) (description (string-utf8 256)))
  (begin
    (asserts! (is-owner charity-id) (err ERR-NOT-AUTHORIZED))
    (asserts! (validate-amount amount) (err ERR-INVALID-AMOUNT))
    (asserts! (validate-bucket bucket) (err ERR-INVALID-BUCKET))
    (asserts! (not (var-get paused)) (err ERR-PAUSED))
    (let ((alloc (unwrap! (map-get? allocations {charity-id: charity-id, bucket: bucket}) (err ERR-INVALID-BUCKET))))
      (asserts! (>= (get balance alloc) amount) (err ERR-INSUFFICIENT-BALANCE)))
    (let ((current-total (get total-balance (unwrap! (map-get? charity-accounts charity-id) (err ERR-CHARITY-NOT-FOUND))))
          (alloc (unwrap! (map-get? allocations {charity-id: charity-id, bucket: bucket}) (err ERR-INVALID-BUCKET)))
          (new-bal (- (get balance alloc) amount)))
      (map-set allocations {charity-id: charity-id, bucket: bucket}
        (merge alloc { balance: new-bal }))
      (map-set charity-accounts charity-id
        (merge (unwrap! (map-get? charity-accounts charity-id) (err ERR-CHARITY-NOT-FOUND))
          { total-balance: (- current-total amount) })))
    (try! (as-contract (stx-transfer? amount tx-sender recipient)))
    (let ((log-id (var-get log-counter)))
      (map-set withdrawal-logs {charity-id: charity-id, log-id: log-id}
        { amount: amount, bucket: bucket, recipient: recipient, timestamp: block-height, description: description })
      (var-set log-counter (+ log-id u1)))
    (ok amount)))

(define-public (pause-contract)
  (begin
    (asserts! (is-eq tx-sender (var-get contract-owner)) (err ERR-NOT-AUTHORIZED))
    (var-set paused true)
    (ok true)))

(define-public (unpause-contract)
  (begin
    (asserts! (is-eq tx-sender (var-get contract-owner)) (err ERR-NOT-AUTHORIZED))
    (var-set paused false)
    (ok true)))

(define-read-only (get-charity-account (charity-id uint))
  (map-get? charity-accounts charity-id))

(define-read-only (get-allocation (charity-id uint) (bucket (string-ascii 32)))
  (map-get? allocations {charity-id: charity-id, bucket: bucket}))

(define-read-only (get-withdrawal-log (charity-id uint) (log-id uint))
  (map-get? withdrawal-logs {charity-id: charity-id, log-id: log-id}))

(define-read-only (get-deposit-log (charity-id uint) (log-id uint))
  (map-get? deposit-logs {charity-id: charity-id, log-id: log-id}))

(define-read-only (get-total-balance (charity-id uint))
  (ok (get total-balance (default-to { total-balance: u0 } (map-get? charity-accounts charity-id)))))

(define-read-only (get-contract-paused)
  (ok (var-get paused)))

(define-public (update-status (charity-id uint) (new-status bool))
  (begin
    (asserts! (is-owner charity-id) (err ERR-NOT-AUTHORIZED))
    (map-set charity-accounts charity-id
      (merge (unwrap! (map-get? charity-accounts charity-id) (err ERR-CHARITY-NOT-FOUND))
        { status: new-status }))
    (ok true)))