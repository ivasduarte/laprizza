% Automated tests for the plots of the AI12 report (benchmark/ai12_plots.pl, AI12.10).
% How to run:  swipl -q -g run_tests -t halt test/ai12_plots.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(library(aggregate)).
:- use_module(library(lists)).
:- use_module(library(readutil)).
:- use_module(library(sgml)).
:- use_module('../benchmark/ai12_plots').

circles(Svg, Color, Count) :-
    format(string(Mark), "r=\"5\" fill=\"~w\"", [Color]),
    aggregate_all(count, sub_string(Svg, _, _, _, Mark), Count).

:- begin_tests(ai12_plots).

% Written again after each run of the experiments; if this fails, run write_plots.
test(committed_plots_belong_to_the_committed_results, [forall(plot_file(Name, File))]) :-
    read_file_to_string(File, Text, [encoding(utf8)]), split_string(Text, "\n", "\r", Committed),
    plot(Name, Svg), split_string(Svg, "\n", "\r", Lines),
    assertion(Committed == Lines).

test(well_formed_xml, [forall(plot_file(_, File))]) :-
    load_structure(File, Dom, [dialect(xml), max_errors(0)]),
    assertion(Dom = [element(_, _, _)]).

% 23 datasets and one dot in the legend for each method.
test(quality_has_every_dataset) :-
    plot(quality, Svg),
    forall(member(C, ['#257de0', '#f47230', '#00b894']), ( circles(Svg, C, N), assertion(N == 24) )).

% Sizes 4 to 9 for the reference, and also 20 to 200 for the heuristics, plus the legend.
test(time_has_every_size) :-
    plot(time, Svg),
    circles(Svg, '#666666', R), circles(Svg, '#257de0', I), circles(Svg, '#f47230', C),
    assertion(R-I-C == 7-11-11).

:- end_tests(ai12_plots).
