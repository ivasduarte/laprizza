% Plots of the AI12 report, drawn from the CSV files of the experiments (AI12.10).
%
% How to run (from ai-scheduling/, after ai12_comparison.pl and ai12_scalability.pl):
%   swipl -g write_plots -t halt benchmark/ai12_plots.pl
% ai12_benchmark.pl (AI12.12) also writes them.
%
% Output: docs/ai-report/images/ai12-quality.svg and ai12-time.svg. The same CSV files always give the
% same images, and the tests compare them with the committed ones.

:- module(ai12_plots, [ write_plots/0, write_plots/2, plot/2, plot/3, plot_file/2 ]).

:- use_module(library(aggregate)).
:- use_module(library(apply)).
:- use_module(library(csv)).
:- use_module(library(lists)).

here(Dir) :- module_property(ai12_plots, file(File)), file_directory_name(File, Dir).

images(Dir) :- here(Here), atom_concat(Here, '/../../docs/ai-report/images', Dir).

plot_file(Name, File) :- images(Dir), plot_file(Dir, Name, File).

plot_file(Dir, Name, File) :-
    member(Name, [quality, time]), format(atom(File), "~w/ai12-~w.svg", [Dir, Name]).

write_plots :- here(Here), images(Images), write_plots(Here, Images).

% write_plots(+CsvDir, +ImageDir)
write_plots(CsvDir, ImageDir) :-
    forall(plot_file(ImageDir, Name, File),
           ( plot(Name, CsvDir, Svg),
             setup_call_cleanup(open(File, write, S, [encoding(utf8), newline(posix)]),
                                write(S, Svg), close(S)) )).

% plot(+Name, -Svg): from the committed CSV files; plot(+Name, +CsvDir, -Svg): from others.
plot(Name, Svg) :- here(Here), plot(Name, Here, Svg).

plot(quality, Dir, Svg) :- rows(Dir, 'comparison.csv', Rows), quality(Rows, Svg).
plot(time, Dir, Svg) :-
    rows(Dir, 'comparison.csv', Small), rows(Dir, 'scalability.csv', Large), time(Small, Large, Svg).

rows(Dir, Name, Rows) :-
    directory_file_path(Dir, Name, File),
    csv_read_file(File, [_|Rows], [functor(row)]).

% method(?Name, -Title, -Color): the same color in both plots; the reference is gray.
method('acceptance-order', "Acceptance order", '#00b894').
method(constructive, "Constructive", '#f47230').
method('insertion-local-search', "Insertion with local search", '#257de0').
method(exhaustive, "Exhaustive (reference)", '#666666').

% ---------------------------------------------------------------------------------------------
% Quality: one line per dataset, one dot per method
% ---------------------------------------------------------------------------------------------

quality(Rows, Svg) :-
    findall(Id, ( member(R, Rows), arg(1, R, Id), arg(3, R, exhaustive) ), Ids),
    length(Ids, Count), Height is 112 + 20 * Count + 46, Bottom is 100 + 20 * Count,
    with_output_to(string(Svg),
      ( svg_start(720, Height, "Gap to best enumerated in each dataset"),
        text(16, 28, title, start, "Total waiting above the best enumerated sequence"),
        text(16, 48, note, start, "Percentage in each dataset. Equal values overlap; the insertion is drawn on top."),
        legend(16, 74, ['insertion-local-search', constructive, 'acceptance-order']),
        forall(member(P, [0, 5, 10, 15, 20, 25, 30, 35]),
               ( percent_x(P, X), line(X, 90, X, Bottom, '#e4e4e4'),
                 Y is Bottom + 18, format(string(T), "~d%", [P]), text(X, Y, tick, middle, T) )),
        forall(nth1(I, Ids, Id), dataset_dots(I, Id, Rows)),
        writeln("</svg>") )).

percent_x(P, X) :- X is 130 + P * 16.

dataset_dots(I, Id, Rows) :-
    Y is 84 + 20 * I, YText is Y + 4,
    text(118, YText, tick, end, Id),
    forall(( member(Name, ['acceptance-order', constructive, 'insertion-local-search']),
             member(R, Rows), arg(1, R, Id), arg(3, R, Name) ),
           ( arg(8, R, P), percent_x(P, X), method(Name, _, Color), dot(X, Y, Color) )).

% ---------------------------------------------------------------------------------------------
% Time: both axes logarithmic, mean of the medians of the datasets of each size
% ---------------------------------------------------------------------------------------------

time(Small, Large, Svg) :-
    with_output_to(string(Svg),
      ( svg_start(720, 440, "Time by number of pizzas"),
        text(16, 28, title, start, "Time of one plan by number of pizzas"),
        text(16, 48, note, start, "Mean of the medians of each size, both axes logarithmic. The insertion stops at 20,000 sequences from 50 pizzas on."),
        legend(16, 74, ['insertion-local-search', constructive, exhaustive]),
        forall(member(Ms-Label, [0.01-"0.01 ms", 0.1-"0.1 ms", 1-"1 ms", 10-"10 ms", 100-"100 ms",
                                 1000-"1 s", 10000-"10 s"]),
               ( time_y(Ms, Y), line(80, Y, 600, Y, '#e4e4e4'), YText is Y + 4,
                 text(72, YText, tick, end, Label) )),
        forall(member(N, [4, 5, 7, 9, 20, 50, 100, 200]),
               ( size_x(N, X), text(X, 408, tick, middle, N) )),
        text(340, 430, note, middle, "Pizzas"),
        forall(member(Name, [exhaustive, constructive, 'insertion-local-search']),
               ( points(Name, Small, Large, Points), curve(Name, Points) )),
        writeln("</svg>") )).

size_x(N, X) :- X is 80 + 520 * (log(N) - log(4)) / (log(200) - log(4)).
time_y(Ms, Y) :- Y is 390 - 290 * (log10(Ms) + 2) / 6.

points(Name, Small, Large, Points) :-
    findall(N-Ms, ( member(R, Small), arg(3, R, Name), arg(2, R, N), arg(11, R, Ms)
                  ; member(R, Large), arg(4, R, Name), arg(3, R, N), arg(11, R, Ms) ), All),
    findall(N, member(N-_, All), Ns0), sort(Ns0, Ns),
    findall(N-Mean, ( member(N, Ns), aggregate_all(count, member(N-_, All), C),
                      aggregate_all(sum(Ms), member(N-Ms, All), Sum), Mean is Sum / C ), Points).

curve(Name, Points) :-
    method(Name, _, Color),
    findall(T, ( member(N-Ms, Points), size_x(N, X), time_y(Ms, Y), format(string(T), "~2f,~2f", [X, Y]) ), Ts),
    atomic_list_concat(Ts, ' ', Path),
    format("<polyline points=\"~w\" fill=\"none\" stroke=\"~w\" stroke-width=\"2\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/>~n", [Path, Color]),
    forall(member(N-Ms, Points), ( size_x(N, X), time_y(Ms, Y), dot(X, Y, Color) )),
    last(Points, LastN-LastMs), size_x(LastN, LX), time_y(LastMs, LY), TX is LX + 10, TY is LY + 4,
    time_label(LastMs, Label), text(TX, TY, label, start, Label).

time_label(Ms, Label) :-
    ( Ms >= 1000 -> S is Ms / 1000, format(string(Label), "~1f s", [S]) ; format(string(Label), "~2f ms", [Ms]) ).

% ---------------------------------------------------------------------------------------------
% SVG
% ---------------------------------------------------------------------------------------------

svg_start(W, H, Title) :-
    format("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 ~d ~d\" width=\"~d\" height=\"~d\" role=\"img\" font-family=\"Helvetica, Arial, sans-serif\">~n", [W, H, W, H]),
    format("<title>~w</title>~n<rect width=\"~d\" height=\"~d\" fill=\"#ffffff\"/>~n", [Title, W, H]).

style(title, 16, 600, '#191919').
style(label, 13, 600, '#191919').
style(note, 12, 400, '#666666').
style(tick, 12, 400, '#666666').

text(X, Y, Style, Anchor, Text) :-
    style(Style, Size, Weight, Color),
    format("<text x=\"~2f\" y=\"~2f\" font-size=\"~d\" font-weight=\"~d\" fill=\"~w\" text-anchor=\"~w\">~w</text>~n",
           [X, Y, Size, Weight, Color, Anchor, Text]).

line(X1, Y1, X2, Y2, Color) :-
    format("<line x1=\"~2f\" y1=\"~2f\" x2=\"~2f\" y2=\"~2f\" stroke=\"~w\" stroke-width=\"1\"/>~n", [X1, Y1, X2, Y2, Color]).

% White ring, so dots that touch stay readable.
dot(X, Y, Color) :-
    format("<circle cx=\"~2f\" cy=\"~2f\" r=\"5\" fill=\"~w\" stroke=\"#ffffff\" stroke-width=\"2\"/>~n", [X, Y, Color]).

legend(X, Y, Names) :-
    forall(nth0(I, Names, Name),
           ( method(Name, Title, Color), DX is X + 6 + I * 210, DY is Y - 4, TX is DX + 12,
             dot(DX, DY, Color), text(TX, Y, note, start, Title) )).
