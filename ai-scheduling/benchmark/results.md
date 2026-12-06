# AI10 benchmark results

- Generated: 2026-12-04T15:58:44+00:00 by `swipl benchmark/ai10_benchmark.pl`
- Environment: SWI-Prolog 11.0.1, x64-win64, 16 logical CPUs, AMD64 Family 25 Model 80 Stepping 0, AuthenticAMD
- Repetitions per completed N: 5; time budget per run: 600 s; memory budget: Prolog stack limit 1,073,741,824 bytes
- Enumeration: streamed (backtracking), no pruning, no symmetry reduction

| N | N! (theoretical) | Evaluated | Status | Wall time mean (s) | Min (s) | Max (s) | Std dev (s) | Best total waiting (s) | Best total gap (s) |
|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| 1 | 1 | 1 | measured | 0.0002 | 0.0001 | 0.0005 | 0.0002 | 135 | 0 |
| 2 | 2 | 2 | measured | 0.0001 | 0.0001 | 0.0002 | 0.0000 | 153 | 18 |
| 3 | 6 | 6 | measured | 0.0004 | 0.0004 | 0.0004 | 0.0000 | 292 | 38 |
| 4 | 24 | 24 | measured | 0.0012 | 0.0011 | 0.0016 | 0.0002 | 467 | 14 |
| 5 | 120 | 120 | measured | 0.0041 | 0.0028 | 0.0052 | 0.0011 | 490 | 60 |
| 6 | 720 | 720 | measured | 0.0193 | 0.0174 | 0.0245 | 0.0031 | 496 | 30 |
| 7 | 5,040 | 5,040 | measured | 0.1920 | 0.1688 | 0.2197 | 0.0185 | 686 | 55 |
| 8 | 40,320 | 40,320 | measured | 1.3966 | 1.1939 | 1.6547 | 0.2247 | 755 | 60 |
| 9 | 362,880 | 362,880 | measured | 13.4184 | 12.4109 | 15.6397 | 1.3232 | 907 | 67 |
| 10 | 3,628,800 | 3,628,800 | measured | 144.9338 | 139.5208 | 153.6662 | 7.1053 | 1152 | 103 |
| 11 | 39,916,800 | 14,419,886 (partial) | timed out at 600 s | 1753.7 (estimated) | - | - | - | not claimed (best evaluated 1196) | not claimed (91) |
| 12 | 479,001,600 | 0 | not run | 22957.5 (estimated) | - | - | - | - | - |

Best sequences (complete runs):

- N=1: p01
- N=2: p01, p02
- N=3: p02, p03, p01
- N=4: p03, p04, p02, p01
- N=5: p02, p03, p01, p04, p05
- N=6: p01, p02, p03, p04, p06, p05
- N=7: p02, p03, p01, p07, p04, p05, p06
- N=8: p01, p02, p03, p08, p07, p04, p05, p06
- N=9: p02, p03, p09, p01, p08, p07, p04, p05, p06
- N=10: p02, p03, p09, p01, p10, p08, p07, p04, p05, p06

Memory after the last complete N: stack_limit 1,073,741,824 bytes; global stack in use 123,640 bytes
