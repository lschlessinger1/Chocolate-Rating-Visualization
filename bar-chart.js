"use strict";
var dataFolder = "";
var cacaoFileName = "flavors_of_cacao.csv";

// Columns:
    // Company: 
        // Name of the company manufacturing the bar.
    // Specific_Bean_Origin_Or_Bar_Name: 
        // The specific geo-region of origin for the bar.
    // REF: 
        // A value linked to when the review was entered in the database. Higher = more recent.
    // Review_Date: 
        // Date of publication of the review.
    // Cocoa_Percent: 
        // Cocoa percentage (darkness) of the chocolate bar being reviewed.
    // Company_Location: 
        // Manufacturer base country.
    // Rating: 
        // Expert rating for the bar.
    // Bean_Type: 
        // The variety (breed) of bean used, if provided.
    // Broad_Bean_Origin: 
        // The broad geo-region of origin for the bean.

// define svg variables
var margin, width, height;

var breakpoint = 768; // min width
var isPhone = window.innerWidth < breakpoint;
var phoneBarWidth = 8; // overview: wide enough to tap
var phoneDetailBarWidth = 36; // one company's bars
var overviewWidth;

var barPad = 1;
var maxRating = 5;
var n, barWidth;

updateDimensions(document.getElementById("main-content").clientWidth);

// define scales
var barXScale = d3.scaleLinear()
    .range([0, width]);
var barYScale = d3.scaleLinear()
    .range([height, 0])
    .domain([0, 5]);

//define axes
var xAxis, yAxis, xIndividualAxis;

// individual bar scale (same y scale)
var barIndividualXScale = d3.scaleBand()
    .rangeRound([0, width])
    .padding(0)
    .paddingInner(0.6)
    .paddingOuter(0.01);
    // .range([0, width]);

var tip = d3.tip()
    .attr('class', 'd3-tip')
    .offset([-10, 0])
    .html(function(d) {
        return "<p><span class='font-weight-bold'>" + d.company + "</span> (" + d.companyLoc + ") <br> Mean Rating: <span class='text-primary font-weight-bold'>" +
            d.meanRating.toFixed(2) + "</span></p>";
    });

var indivTip = d3.tip()
    .attr('class', 'd3-tip')
    .offset([-10, 0])
    .html(function(d) {
        var beanOrigin = d.broadBeanOrigin.trim();
        var beanType = d.beanType.trim();
        var beanTypeLine = beanType ? "<br> Bean Type: " + beanType : "";
        var beanOriginLine = beanOrigin ? "<br> Bean Origin: " + beanOrigin : "";
        return "<p><span class='font-weight-bold'>" + d.name + "</span> (" + d.pctCocoa + ") <br> Rating: <span class='text-primary font-weight-bold'>" +
            d.rating.toFixed(2) + "</span>" + beanTypeLine + beanOriginLine +"</p>";
    });

// define canvas SVG
var scroller = document.getElementById("canvas");
var svg = d3.select("body #canvas")
    .append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom);
var canvas = svg.append("g")
    .attr("transform", "translate(" + margin.left + "," + margin.top + ")");

canvas.call(tip);
canvas.call(indivTip);

// touch screens have no hover: a tooltip stays open until the next touch
var noHover = window.matchMedia("(hover: none)").matches;
document.addEventListener("touchstart", function() {
    tip.hide();
    indivTip.hide();
}, { passive: true });

// keep the y axis in view while the chart scrolls sideways on phones
scroller.addEventListener("scroll", pinYAxis);

// redraw when the space changes, e.g. when a phone is rotated
var lastWindowWidth = window.innerWidth;
window.addEventListener("resize", function() {
    if (window.innerWidth === lastWindowWidth) {
        return; // only the height changed (phone address bar)
    }
    lastWindowWidth = window.innerWidth;
    isPhone = window.innerWidth < breakpoint;
    updateDimensions(document.getElementById("main-content").clientWidth);
    createBarChart();
});


var secondarySortProp = "meanRating"; // for now choose from {cocoaPercent, meanRating}
var colorGrouping = "companyLoc"; // for now 

createBarChart();

// helper functions
function updateDimensions(winWidth) {
    margin = {
        top: 20,
        right: 50,
        bottom: 70,
        left: 50
    };

    if (isPhone) {
        margin.top = 65; // room for the back button and title
        margin.right = 10;
        margin.bottom = 100; // room for the angled labels
        // sized for the bars once the data has loaded
        width = overviewWidth || winWidth - margin.left - margin.right;
        height = 320;
        return;
    }

    width = winWidth - margin.left - margin.right;
    height = .6 * width; // aspect ratio is 0.6
    // height = 500 - margin.top - margin.bottom;
}

function setChartWidth(newWidth) {
    width = newWidth;
    barXScale.range([0, width]);
    barYScale.range([height, 0]);
    barIndividualXScale.rangeRound([0, width]);
    svg.attr("width", width + margin.left + margin.right)
        .attr("height", height + margin.top + margin.bottom);
}

function pinYAxis() {
    if (isPhone) {
        canvas.select("#y-axis-pinned")
            .attr("transform", "translate(" + scroller.scrollLeft + ",0)");
    }
}

// width of the chart area that is visible without scrolling
function visibleWidth() {
    return scroller.clientWidth - margin.left - margin.right;
}

// show a tooltip, shifted sideways if needed so that it stays on screen
function showOnScreen(tooltip) {
    return function() {
        tooltip.show.apply(this, arguments);
        var node = d3.selectAll(".d3-tip").nodes().filter(function(elt) {
            return elt.style.opacity == 1;
        })[0];
        if (!isPhone || !node) {
            return;
        }
        var box = node.getBoundingClientRect();
        var maxLeft = document.documentElement.clientWidth - box.width - 5;
        var left = Math.max(5, Math.min(box.left, maxLeft));
        node.style.left = (parseFloat(node.style.left) + left - box.left) + "px";
    };
}

function createBarChart() {
    canvas.html("");
    tip.hide();
    indivTip.hide();
    d3.csv(dataFolder + cacaoFileName, init); // load data, then initialize chart
}

function init(dataset) {
    // first augment dataset by chunking into {company: mean rating} objects
    var uniqueCompanies = createUniqueCompanies(dataset);

    // add company to object and convert to array
    var companyData = createCompanyDataArr(uniqueCompanies);

    n = companyData.length;
    if (isPhone) {
        overviewWidth = n * phoneBarWidth;
    }
    setChartWidth(isPhone ? overviewWidth : width);
    barWidth = width / n;

    // sort by company, then something else (in this case mean rating)
    companyData = sortCompanyData(companyData, secondarySortProp);

    // coloring scheme
    // color by company location

    // count unique company locations

    var uniqueGroupDict = {};
    var i = 0;
    companyData.forEach((element) => {
        var group = element[colorGrouping];
        if (uniqueGroupDict.hasOwnProperty(group)) {
            uniqueGroupDict[group] = {
                sum: uniqueGroupDict[group].sum + 1,
                endIdx: i
            };
        } else {
            uniqueGroupDict[group] = {
                sum: 1,
                endIdx: i
            };
        }
        i++;
    });

    var uniqueGroups = Object.keys(uniqueGroupDict)
    var numUniqueGroups = uniqueGroups.length;

    var colorScales = generateColorScales(numUniqueGroups);

    // create map from company location name to [0...numUniqueCompanyLocs]
    var groupDict = {};
    var availableIndices = d3.range(colorScales.length);
    for (var i = 0; i < numUniqueGroups; i++) {
        var idx = availableIndices[i % availableIndices.length];
        groupDict[uniqueGroups[i]] = {
            index: i,
            scaleIdx: idx
        };
    }

    // addBars
    addBars(companyData, groupDict, colorScales, colorGrouping);

    addCountryLabels(companyData, uniqueGroupDict, numUniqueGroups);

    //  Create Axes
    xAxis = d3.axisBottom(barXScale)
        .ticks(0);
    yAxis = d3.axisLeft(barYScale)
        .ticks(5);

    var xPadding = 0;
    canvas.append("g")
        .attr("id", "x-axis")
        .attr("class", "axis")
        .attr("transform", "translate(0," + (height) + ")")
        .call(xAxis);
    canvas.append("text")
        .attr("id", "x-axis-text")
        .attr("class", "axis-text")
        .attr("x", isPhone ? visibleWidth() / 2 : width / 2)
        .attr("y", height)
        .attr("dy", "2em")
        .attr("text-anchor", "middle")
        .text("Artisanal Chocolate Companies");

    var yAxisGroup = canvas.append("g")
        .attr("id", "y-axis-pinned");
    if (isPhone) {
        // hides the bars that scroll under the axis
        yAxisGroup.append("rect")
            .attr("class", "y-axis-background")
            .attr("x", -margin.left)
            .attr("y", -margin.top)
            .attr("width", margin.left - 2)
            .attr("height", height + margin.top + margin.bottom)
            .attr("fill", "white");
    }
    yAxisGroup.append("g")
        .attr("id", "y-axis")
        .attr("class", "axis")
        .attr("transform", "translate(" + -2 + ",0)")
        .call(yAxis);
    yAxisGroup.append("text")
        .attr("id", "y-axis-text")
        .attr("class", "axis-text")
        .attr("transform", "rotate(-90)")
        .attr("y", 6)
        .attr("x", -height / 2)
        .attr("text-anchor", "middle")
        .attr("dy", "-2em")
        .text("Mean Rating");
    pinYAxis();
}

function createUniqueCompanies(dataset) {
    var uniqueCompanies = {};

    dataset.forEach(function(element) {
        var company = element.Company;
        var rating = parseFloat(element.Rating);
        var companyLocation = element.Company_Location;
        var pctCocoa = element.Cocoa_Percent;
        var broadBeanOrigin = element.Broad_Bean_Origin;
        var beanType = element.Bean_Type
        var barName = element.Specific_Bean_Origin_Or_Bar_Name;
        var reviewDate = element.Review_Date;
        // Company, Specific_Bean_Origin_Or_Bar_Name, REF, Review_Date, Cocoa_Percent, Company_Location 
        // Rating, Bean_Type, Broad_Bean_Origin

        if (uniqueCompanies.hasOwnProperty(company)) {
            var prevNumBars = uniqueCompanies[company].numBars;
            var prevBars = uniqueCompanies[company].bars;
            var prevTotalRating = uniqueCompanies[company].totalRating;
            var newNumBars = prevNumBars + 1;
            var newBar = {
                name: barName,
                rating: rating,
                pctCocoa: pctCocoa,
                broadBeanOrigin: broadBeanOrigin,
                beanType: beanType,
                reviewDate: reviewDate
            };

            var newBars = prevBars;
            newBars.push(newBar)
            var newTotalRating = prevTotalRating + rating;
            uniqueCompanies[company].numBars = newNumBars;
            uniqueCompanies[company].bars = newBars;
            uniqueCompanies[company].totalRating = newTotalRating;
            uniqueCompanies[company].meanRating = newTotalRating / newNumBars;
        } else {
            var bar = {
                name: barName,
                rating: rating,
                pctCocoa: pctCocoa,
                broadBeanOrigin: broadBeanOrigin,
                beanType: beanType,
                reviewDate: reviewDate,
                beanType: beanType
            };
            var bars = [];
            bars.push(bar)
            uniqueCompanies[company] = {
                numBars: 1,
                bars: bars,
                totalRating: rating,
                meanRating: rating,
                companyLoc: companyLocation,
            };
        }
    });

    return uniqueCompanies;
}

function createCompanyDataArr(uniqueCompanies) {
    var companyData = [];

    Object.entries(uniqueCompanies).forEach(([key, value]) => {
        value.company = key;
        companyData.push(value);
    });

    return companyData;
}

function sortCompanyData(companyData, secondarySortProp) {
    return companyData.sort(function(c1, c2) {
        var locA = c1.companyLoc;
        var locB = c2.companyLoc;
        if (locA.localeCompare(locB) == 1) {
            return 1;
        } else if (locA.localeCompare(locB) == -1) {
            return -1;
        } else {
            var propA = c1[secondarySortProp];
            var propB = c2[secondarySortProp];
            if (propA > propB) {
                return -1;
            } else if (propA < propB) {
                return 1;
            } else {
                return 0;
            }
        }
    });
}

// inspired by: https://stackoverflow.com/questions/20847161/how-can-i-generate-as-many-colors-as-i-want-using-d3
function generateColorScales(numUniqueGroups) {
    var colorDomain = [0, numUniqueGroups - 1];
    var colorInterpoolator = d3.interpolateHcl;

    var colorScales = [
        d3.scaleLinear()
        .domain(colorDomain)
        .interpolate(colorInterpoolator)
        .range(["#a6cee3", "#fdbf6f"]),
        d3.scaleLinear()
        .domain(colorDomain)
        .interpolate(colorInterpoolator)
        .range(["#1f78b4", "#ff7f00"]),
        d3.scaleLinear()
        .domain(colorDomain)
        .interpolate(colorInterpoolator)
        .range(["#b2df8a", "#cab2d6"]),
        d3.scaleLinear()
        .domain(colorDomain)
        .interpolate(colorInterpoolator)
        .range(["#33a02c", "#6a3d9a"]),
        d3.scaleLinear()
        .domain(colorDomain)
        .interpolate(colorInterpoolator)
        .range(["#fb9a99", "#ffff99"]),
        d3.scaleLinear()
        .domain(colorDomain)
        .interpolate(colorInterpoolator)
        .range(["#e31a1c", "#b15928"])
    ];

    return colorScales
}

function addBars(companyData, groupDict, colorScales, colorGrouping) {
    // set domain of axes  
    barXScale.domain([0, n]);
    canvas.selectAll("rect.bar")
        .data(companyData)
        .enter()
        .append("rect")
        .attr("class", "bar")
        .attr("id", function(d, i) {
            var barId = "bar-id-" + i; // company names can hold characters that break selectors
            return barId;
        })
        .attr("x", function(d, i) {
            return barXScale(i);
        })
        .attr("y", function(d) {
            return height - barYScale(maxRating - d.meanRating);
        })
        .attr("width", barWidth - barPad)
        .attr("height", function(d) {
            return barYScale(maxRating - d.meanRating);
        })
        .attr("fill", function(d, i) {
            var companyDict = groupDict[d[colorGrouping]];
            var colorVal = companyDict.index;
            var colorScale = colorScales[companyDict.scaleIdx];
            return colorScale(colorVal);
        })
        .on("mouseover", showOnScreen(tip))
        .on("mouseout", tip.hide)
        .on("click", function(d, i) {
            // disable double clicking
            d3.select(this).on("click", null);

            var bars = d.bars;

            // set scale for new plot
            var numBars = bars.length;

            if (isPhone) {
                // fit the company's bars to the screen, scrolling only if there are many
                setChartWidth(Math.max(visibleWidth(), numBars * phoneDetailBarWidth));
                canvas.select("#x-axis").call(xAxis);
                scroller.scrollLeft = 0;
                pinYAxis();
            }

            // TODO: create another bar chart
            // animate selected maker by expanding outward
            var barId = "bar-id-" + i; // company names can hold characters that break selectors
            var barSelector = "#" + barId;

            var hideUnselectedBarsDuration = 200;
            canvas.selectAll("rect.bar:not(" + barSelector + ")")
                .transition()
                .attr("y", height)
                .attr("height", 0)
                .duration(hideUnselectedBarsDuration);

            // remove country labels
            canvas.selectAll(".country-label")
                .remove();

            // remove old tooltip handlers
            canvas.select(barSelector).on('mouseover', null);
            canvas.select(barSelector).on('mouseout', null);

            // hide tooltip
            tip.hide(d);

            // change axis labels
            canvas.select("#x-axis-text")
                .text("");

            canvas.select("#y-axis-text")
                .text("Rating");

            // sort bars by rating
            bars = bars.sort(function(a, b){ 
                return b.rating - a.rating; 
            });

            // set bar domain
            barIndividualXScale.domain(bars.map(bar => bar.name));

            // reset padding for few # of bars
            if (numBars < 5) {
                barIndividualXScale
                    .paddingOuter(0.9)
                    .paddingInner(0.2);
            } else {
                // reset normal padding
                barIndividualXScale
                    .paddingInner(0.6)
                    .paddingOuter(0.01);
            }

            // get hue of bars by original country color
            var companyDict = groupDict[d[colorGrouping]];
            var colorVal = companyDict.index;
            var colorScale = colorScales[companyDict.scaleIdx];
            var hue = colorScale(colorVal);

            // add axis labels
            xIndividualAxis = d3.axisBottom(barIndividualXScale);            

            var axisLabels = canvas.append("g")
                .attr("class", "x-axis-individual")
                .attr("transform", "translate(0, " + height + ")")
                .call(xIndividualAxis)
                .selectAll(".tick text")  
                .style("font-size", "9px")
                .style("font-family", "sans-serif")             
                .call(isPhone ? shorten : wrap, barIndividualXScale.bandwidth());

            // if more than 25 bars, rotate the axis labels
            var rotateThresh = isPhone ? 4 : 25;
            if (bars.length > rotateThresh) {
                axisLabels.attr("transform", "rotate(-45)")
                    .style("text-anchor", "end")
            }

            // add title to plot, shrinking long names to fit a phone
            var title = d.company + " (" + d.companyLoc + ")";
            var phoneTitleSize = Math.min(16, 2 * visibleWidth() / title.length) + "px";
            canvas.append("text")
                .attr("id", "bar-title-detail")
                .attr("x", isPhone ? visibleWidth() / 2 : width / 2)
                .attr("y", isPhone ? -12 : -5)
                .attr("alignment-baseline","middle")
                .attr("text-anchor", "middle")
                .style("font-family", "sans-serif")
                .style("font-size", isPhone ? phoneTitleSize : "1.5em")
                .text(title);

            // animate new bars
            // make the bar full width
            var selectedBar = canvas.select(barSelector);
            var expandSelectedBarDuration = 100;
            selectedBar
                .transition()
                .attr("width", barIndividualXScale.bandwidth())
                .delay(hideUnselectedBarsDuration)
                .duration(hideUnselectedBarsDuration + expandSelectedBarDuration);

            // remove all previous rects
            var removePrevRectsDelay = hideUnselectedBarsDuration + expandSelectedBarDuration + 100;
            canvas.selectAll("rect.bar")
                .transition()
                .remove()
                .delay(removePrevRectsDelay);
            
            

            // add chocolate bars for the company
            var individBars = canvas.selectAll("rect.individual")
                .data(bars, function(d) { return d.rating; })
                .enter()
                .append("rect")
                .attr("class", "bar individual")
                .attr("id", function(d, i) {
                    var barId = "bar-id-" + d.name.split(" ").join("-").replace(/\(|\)|\'|\.|\&/g, "-")
                    return barId;
                })
                .attr("fill", function(datum, i) {
                    // fill color shade by percent cacao
                    var pctCocoa = parseInt(datum.pctCocoa) / 100.0;
                    return getBarColor(hue, pctCocoa);
                });

            // place all bars on top of expanded original first
            individBars
                .transition()
                .attr("x", selectedBar.attr("x"))
                .attr("y", selectedBar.attr("y"))
                .attr("width",  barIndividualXScale.bandwidth())
                .attr("height", selectedBar.attr("height"))
                .delay(removePrevRectsDelay);

            individBars
                .transition()
                .attr("x", function(d, i) {
                    return barIndividualXScale(d.name);
                })
                .attr("y", function(d) {
                    return height - barYScale(maxRating - d.rating);
                })
                .attr("width", barIndividualXScale.bandwidth())
                .attr("height", function(d) {
                    return barYScale(maxRating - d.rating);
                })
                .delay(function (d,i){ return removePrevRectsDelay + i * 100;});

            individBars  
                .on("mouseover", showOnScreen(indivTip))
                .on("mouseout", noHover ? null : indivTip.hide);

            // add back button and title
            var btnWidth = isPhone ? 70 : width / 8;
            var btnHeight = isPhone ? 36 : 25;
            var xShift = 5;
            var yShift = isPhone ? -62 : -5;
            canvas.append("rect")
                .attr("id", "back-btn")
                .attr("x", xShift)
                .attr("y", yShift)
                .attr("width", btnWidth)
                .attr("height", btnHeight)
                .attr("fill", "lightgray")
                .attr("opacity", 0.50)
                .attr("rx", 3)
                .attr("ry", 3)
                .on("mouseover", handleBackButtonMouseOver)
                .on("mouseout", handleBackButtonMouseOut)
                .on("click", handleBackButtonClick)
                .style("cursor", "pointer")
                .style("stroke", "black")
                .style("stroke-width", 1);

            canvas.append("text")
                .attr("x", btnWidth / 2 + xShift)
                .attr("y", btnHeight / 2 + yShift)
                .on("mouseover", handleBackButtonMouseOver)
                .on("mouseout", handleBackButtonMouseOut)
                .on("click", handleBackButtonClick)
                .style("cursor", "pointer")
                .attr("alignment-baseline","middle")
                .attr("text-anchor", "middle")
                .html("&#8249; Back");
        });
}

// back button handlers
function handleBackButtonMouseOver(elt) {
    canvas.select("#back-btn")
        .attr("fill", "gray");
}

function handleBackButtonMouseOut(elt) {
    canvas.select("#back-btn")
        .attr("fill", "lightgray");
}

function handleBackButtonClick(elt) {
    // TODO: reset plot
    // for now just create bar chart
    createBarChart();
}

function addCountryLabels(companyData, uniqueGroupDict, numUniqueGroups) {
    // add country labels
    var countryXScale = d3.scaleLinear()
        .domain([0, numUniqueGroups])
        .range([0, width]);

    var startIdx = 0;

    Object.entries(uniqueGroupDict).forEach(([location, val]) => {
        var numOccurences = val.sum;
        var endIdx = val.endIdx;
        var middleIdx = (startIdx + endIdx) / 2;
        var minCountryRating = 5;
        for (var i = startIdx; i < endIdx; i++) {
            minCountryRating = Math.min(minCountryRating, companyData[i].meanRating);
        }

        if (numOccurences > 40) {
            // add horizontal label

            // need to map country index to 0...n
            canvas.append("text")
                .attr("x", barXScale(middleIdx))
                .attr("y", height - barYScale(5 - minCountryRating / 2))
                .attr("class", "country-label")
                .style("stroke", "black")
                .attr("shape-rendering", "crispEdges")
                .attr("font-family", "sans-serif")
                .attr("font-size", "3em")
                .style("opacity", "0.9")
                .attr("alignment-baseline", "middle")
                .attr("text-anchor", "middle")
                .text(location);
        } else if (numOccurences > 5) {
            // add vertical label
            canvas.append("text")
                .attr("transform", "rotate(-90)")
                .attr("x", -(height - barYScale(5 - minCountryRating / 2)))
                .attr("y", barXScale(middleIdx))
                .attr("class", "country-label")
                .style("stroke", "black")
                .style("opacity", "0.9")
                .attr("shape-rendering", "crispEdges")
                .attr("font-family", "sans-serif")
                .attr("font-size", "0.75em")
                .attr("alignment-baseline", "middle")
                .attr("text-anchor", "middle")
                .text(location);
        }

        startIdx = endIdx + 1;
    });
}

// one short line per label; the tooltip has the full name
function shorten(text) {
    var maxLength = 16;
    text.text(function(name) {
        return name.length > maxLength ? name.slice(0, maxLength - 1).trim() + "\u2026" : name;
    });
}

// from: https://bl.ocks.org/mbostock/7555321
function wrap(text, width) {
  var numLabels = text.size();
  var labelThreshold = 20;

  text.each(function() {
    
    var text = d3.select(this),
        words = text.text().split(/\s+/).reverse(),
        word,
        line = [],
        lineNumber = 0,
        lineHeight = 1.1, // ems
        y = text.attr("y"),
        dy = parseFloat(text.attr("dy")),
        tspan = text.text(null).append("tspan").attr("x", 0).attr("y", y).attr("dy", dy + "em");

    if (numLabels >= labelThreshold) {
        // just get first 7 characters
        var wordThreshold = 6;
        var joinedWords = words.reverse().join(" ");
        words = [];
        var newWord = joinedWords.slice(0, wordThreshold);
        if (joinedWords.length >= wordThreshold) {
            newWord += "...";
        }
        words.push(newWord)
    }

    while (word = words.pop()) {
      line.push(word);
      tspan.text(line.join(" "));
      if (tspan.node().getComputedTextLength() > width) {
        line.pop();
        tspan.text(line.join(" "));
        line = [word];
        tspan = text.append("tspan").attr("x", 0).attr("y", y).attr("dy", ++lineNumber * lineHeight + dy + "em").text(word);
      }
    }
  });
}

function getBarColor(hue, pctCocoa) {
    var modePctCocoa = 70.0 / 100.0;
    var stepSize = 10;
    var shadeAdjustment = Math.abs(modePctCocoa * stepSize - pctCocoa * stepSize);
    var color = d3.rgb(hue);
    if (pctCocoa < modePctCocoa) {
        color = color.brighter(shadeAdjustment);
    } else if (pctCocoa > modePctCocoa) {
        color = color.darker(shadeAdjustment);
    }   

    return color;
}