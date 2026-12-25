/*
 * Starter labs: one or more of each kind, across disciplines. Each is a spec for assets/lab-engine.js.
 * Instructors copy one and change it. Tests check these against textbook values, but an instructor in the
 * field should still review a lab before students use it.
 */
(function (global) {
  "use strict";
  const choice = (prompt, options, answer, why, extra) => ({ type: "choice", prompt, options, answer, why, ...extra });
  const number = (prompt, answer, unit, tolerance, why, extra) => ({ type: "number", prompt, answer, unit, tolerance, why, ...extra });
  const text = (prompt, model) => ({ type: "text", prompt, model });
  const G = { canvas: true };

  const LABS = [
    {
      id: "pendulum", kind: "experiment", title: "Pendulum: gravity on an unknown world", subject: "Physics", minutes: 45,
      objectives: ["Test which variables affect a pendulum's period.", "Turn a curved relationship into a straight line.", "Use a slope to calculate the acceleration due to gravity."],
      background: "A pendulum's period is the time for one full swing, out and back. For small swings, theory predicts T = 2π√(L/g), where L is the length and g is the acceleration due to gravity.\n\nSquaring both sides gives T² = (4π²/g)L. So a graph of T² against L should be a straight line through zero, and its slope tells you g.\n\nYou're on a world where g is unknown. The stopwatch times 10 full swings, because timing one swing by hand isn't precise.",
      limits: "The model ignores air resistance and the mass of the string. It does include the small effect of wide swings.",
      steps: ["Choose a length, then take a reading. Change only the mass and take another. Does the mass matter?", "Change only the release angle. Compare 5° with 40°.", "Keep the angle at 10° or less. Take readings at six or more lengths, from the shortest to the longest.", "Add a calculated column for the period squared, T². The stopwatch column is the time for 10 swings, so divide by 10 before squaring.", "Graph T² against length and add a line through zero."],
      prelab: [choice("The stopwatch reads 20.0 s for 10 swings. What is the period?", ["0.5 s", "2.0 s", "20.0 s", "200 s"], 1, "The period is the time for one swing: 20.0 s ÷ 10 = 2.0 s."), choice("In T² = (4π²/g)L, what is the slope of a graph of T² against L?", ["g", "4π²/g", "g/4π²", "2π"], 1, "T² is on the vertical axis and L on the horizontal, so the slope is what multiplies L.")],
      predict: "Which will change the period: length, mass or release angle? Say why.",
      minRows: 8,
      hidden: [{ id: "g", label: "Gravity on this world", unit: "m/s²" }],
      samples: [{ g: 1.62 }, { g: 3.71 }, { g: 8.87 }, { g: 9.81 }, { g: 11.15 }, { g: 24.79 }],
      inputs: [{ id: "L", label: "Length", unit: "m", min: 0.2, max: 2, step: 0.05, value: 1 }, { id: "m", label: "Mass", unit: "g", min: 20, max: 200, step: 10, value: 50 }, { id: "a", label: "Release angle", unit: "°", min: 5, max: 40, step: 5, value: 10 }],
      calc: [{ id: "rad", expr: "a*pi/180" }, { id: "T", expr: "2*pi*sqrt(L/g)*(1+rad^2/16+11*rad^4/3072)" }],
      outputs: [{ id: "t10", label: "Time for 10 swings", unit: "s", expr: "10*T", noise: "0.08", digits: 2 }],
      graph: { x: "L", y: "t10" }, scene: { type: "pendulum", length: "L/2", angle: "a", period: "T", bob: "m/200" },
      analysis: [choice("Which variable has a clear effect on the period?", ["Mass", "Length", "Release angle, between 5° and 10°", "All three equally"], 1, "Changing the mass makes no difference beyond timing error, and small angles barely matter. Length does.", G),
        number("Use sample {sample}. What is the acceleration due to gravity on this world?", "g", "m/s²", "8%", "g = 4π² ÷ slope of the T² against L graph.", G),
        text("How did you use your graph to find g? Give the slope and its units.", "States the slope in s²/m and calculates g = 4π²/slope."), text("Your line doesn't pass exactly through every point. What caused the scatter, and what would reduce it?", "Hand-timing error; time more swings or repeat and average.")]
    },
    {
      id: "circuits", kind: "experiment", title: "Ohm's law: resistor and light bulb", subject: "Physics", minutes: 40,
      objectives: ["Measure how current changes with voltage.", "Find a resistance from a graph.", "Tell an ohmic component from one that isn't."],
      background: "Ohm's law says V = IR: the voltage across a component equals the current through it times its resistance.\n\nIf the resistance stays the same, a graph of voltage against current is a straight line through zero with slope R. Components like that are called ohmic. Not everything is: a bulb's filament gets hot, and its resistance changes.\n\nThe ammeter reads in milliamps (mA). 1000 mA = 1 A.",
      limits: "The model treats the wires and meters as perfect and the resistor as staying at one temperature.",
      steps: ["Choose the resistor. Take readings at six or more voltages from 1 V to 12 V.", "Add a calculated column that turns the current into amps.", "Graph voltage (vertical) against current in amps (horizontal). Add a line through zero.", "Repeat with the bulb and compare the shapes."],
      prelab: [choice("A 100 Ω resistor has 5 V across it. What is the current?", ["0.05 A", "0.5 A", "20 A", "500 A"], 0, "I = V/R = 5/100 = 0.05 A, or 50 mA.")],
      predict: "Will the bulb's graph be a straight line? Why or why not?", minRows: 12,
      hidden: [{ id: "R", label: "Resistor", unit: "Ω" }], samples: [{ R: 47 }, { R: 68 }, { R: 100 }, { R: 150 }, { R: 220 }, { R: 330 }],
      inputs: [{ id: "part", label: "Component", options: [{ label: "Resistor", value: 0 }, { label: "Light bulb", value: 1 }], value: 0 }, { id: "V", label: "Voltage", unit: "V", min: 0, max: 12, step: 0.5, value: 3 }],
      calc: [{ id: "amps", expr: "if(part==0, V/R, 0.055*V^0.55)" }],
      outputs: [{ id: "I", label: "Current", unit: "mA", expr: "1000*amps", noise: "1%", digits: 1, min: 0 }],
      graph: { x: "I", y: "V" }, scene: { type: "circuit", volts: "V", amps: "amps", glow: "if(part==1, V/12, 0)", lamp: "part" },
      analysis: [number("Use sample {sample}. What is the resistance of the resistor?", "R", "Ω", "6%", "The slope of voltage against current (in amps) is the resistance.", G),
        choice("What happens to the bulb's resistance as the voltage goes up?", ["It stays the same", "It increases", "It decreases", "It drops to zero"], 1, "Doubling the voltage gives less than double the current, so V/I goes up as the filament heats.", G), text("Is the bulb ohmic? Use two of your readings as evidence.", "No: compares V/I at two voltages and shows it isn't constant.")]
    },
    {
      id: "enzyme", kind: "experiment", title: "Enzyme kinetics and inhibitors", subject: "Biology", minutes: 60,
      objectives: ["Measure how reaction rate depends on substrate concentration.", "Estimate Vmax and Km from data.", "Identify a type of inhibitor from its effect on Vmax and Km."],
      background: "Enzymes speed up reactions. With more substrate the rate rises, but only until every enzyme is busy. That top rate is Vmax. The substrate concentration that gives half of Vmax is Km, the Michaelis constant.\n\nThe rate follows v = Vmax[S] / (Km + [S]). A curve is hard to read by eye, so biologists often plot 1/v against 1/[S]. That gives a straight line: its intercept is 1/Vmax and its slope is Km/Vmax.\n\nInhibitors slow enzymes down. A competitive inhibitor blocks the active site, so enough substrate can outcompete it. A noncompetitive inhibitor changes the enzyme somewhere else, so adding substrate doesn't help.",
      limits: "The temperature and pH effects are simplified shapes, not data for a particular enzyme. The model gives the starting rate, before substrate runs low.",
      steps: ["Keep the temperature at 37 °C, the pH at 7.4 and no inhibitor. Take readings at eight or more substrate concentrations, with several below 5 mM.", "Graph rate against substrate concentration.", "Add calculated columns for 1/[S] and 1/rate. Graph them and add a straight line.", "Repeat with inhibitor X, then inhibitor Y.", "Return to no inhibitor and 10 mM substrate. Find the temperature and pH where the enzyme works fastest."],
      prelab: [choice("An enzyme has a Vmax of 80 and a Km of 2 mM. What is the rate at 2 mM substrate?", ["20", "40", "80", "160"], 1, "When [S] = Km, the rate is half of Vmax."), choice("Which kind of inhibitor can be overcome by adding more substrate?", ["Competitive", "Noncompetitive", "Both", "Neither"], 0, "It competes for the active site, so more substrate wins more often.")],
      predict: "What will happen to the rate at 60 °C, and why?", minRows: 16,
      hidden: [{ id: "Vm", label: "Vmax", unit: "µmol/min" }, { id: "Km", label: "Km", unit: "mM" }], samples: [{ Vm: 60, Km: 1.5 }, { Vm: 75, Km: 2 }, { Vm: 90, Km: 3 }, { Vm: 110, Km: 2.5 }, { Vm: 130, Km: 4 }, { Vm: 150, Km: 3.5 }],
      inputs: [{ id: "S", label: "Substrate [S]", unit: "mM", min: 0.5, max: 30, step: 0.5, value: 10 }, { id: "T", label: "Temperature", unit: "°C", min: 5, max: 70, step: 1, value: 37 }, { id: "pH", label: "pH", min: 3, max: 11, step: 0.2, value: 7.4 }, { id: "inh", label: "Inhibitor", options: [{ label: "None", value: 0 }, { label: "Inhibitor X", value: 1 }, { label: "Inhibitor Y", value: 2 }], value: 0 }],
      calc: [{ id: "heat", expr: "2^((T-37)/10)*(1+exp((37-47)/2))/(1+exp((T-47)/2))", note: "Doubles every 10 °C until the enzyme starts to unfold near 47 °C" }, { id: "acid", expr: "bell(pH,7.4,1.3)" }, { id: "Vapp", expr: "Vm*if(inh==2,0.45,1)" }, { id: "Kapp", expr: "Km*if(inh==1,3,1)" }],
      outputs: [{ id: "v", label: "Reaction rate", unit: "µmol/min", expr: "Vapp*S/(Kapp+S)*heat*acid", noise: "2.5%", digits: 1, min: 0 }],
      graph: { x: "S", y: "v" }, scene: { type: "reaction", rate: "v/Vm", temp: "T", label: "Enzyme and substrate" },
      analysis: [number("Use sample {sample}, with no inhibitor at 37 °C and pH 7.4. What is Vmax?", "Vm", "µmol/min", "12%", "1 divided by the intercept of the 1/rate against 1/[S] line.", G), number("Use sample {sample}, with no inhibitor at 37 °C and pH 7.4. What is Km?", "Km", "mM", "25%", "Slope ÷ intercept of the 1/rate against 1/[S] line.", G),
        choice("Which inhibitor is competitive?", ["Inhibitor X", "Inhibitor Y", "Both", "Neither"], 0, "X raises Km and leaves Vmax alone. Y lowers Vmax and leaves Km alone.", G), text("Explain why the rate falls sharply above about 45 °C but only slowly below 37 °C.", "Above: the enzyme unfolds (denatures) and the active site is lost. Below: molecules move more slowly and collide less often.")]
    },
    {
      id: "titration", kind: "experiment", title: "Titration of a weak acid", subject: "Chemistry", minutes: 60,
      objectives: ["Collect a titration curve.", "Find the equivalence point and the acid's concentration.", "Read pKa from the half-equivalence point."],
      background: "In a titration you add a base of known concentration to an acid of unknown concentration. When the moles of base equal the moles of acid, you've reached the equivalence point, and the pH jumps.\n\nAt that point, Ca × Va = Cb × Vb for an acid with one acidic hydrogen.\n\nHalfway to the equivalence point, half the acid has become its conjugate base. There, pH = pKa.\n\nYour flask holds 25.0 mL of an unknown weak acid. The burette holds 0.100 M NaOH.",
      limits: "The model uses concentrations in place of activities, a fixed temperature of 25 °C and instant mixing.",
      steps: ["Take a reading with 0 mL of base added.", "Take readings every 2 to 5 mL to find roughly where the pH jumps.", "Go back and take readings every 0.5 mL or closer around the jump.", "Graph pH against volume and find the steepest point.", "Read the pH at half that volume."],
      prelab: [choice("25.0 mL of an acid needs 20.0 mL of 0.100 M NaOH. What is the acid's concentration?", ["0.0400 M", "0.0800 M", "0.125 M", "0.200 M"], 1, "(0.100 × 20.0) ÷ 25.0 = 0.0800 M."), choice("At the equivalence point of a weak acid and a strong base, the solution is:", ["Acidic", "Neutral", "Basic"], 2, "The conjugate base left in solution reacts with water to make some OH⁻.")],
      predict: "Where will the pH change fastest: at the start, halfway or near the equivalence point?", minRows: 12,
      hidden: [{ id: "Ca", label: "Acid concentration", unit: "M" }, { id: "pKa", label: "pKa" }], samples: [{ Ca: 0.072, pKa: 4.76 }, { Ca: 0.084, pKa: 3.75 }, { Ca: 0.096, pKa: 4.2 }, { Ca: 0.108, pKa: 4.87 }, { Ca: 0.12, pKa: 3.86 }, { Ca: 0.132, pKa: 4.76 }],
      inputs: [{ id: "Vb", label: "NaOH added", unit: "mL", min: 0, max: 50, step: 0.1, value: 0 }],
      outputs: [{ id: "pH", label: "pH", unit: "", expr: "titration(Ca,25,0.1,Vb,pKa)", noise: "0.02", digits: 2 }],
      graph: { x: "Vb", y: "pH" }, scene: { type: "beaker", level: "0.3+Vb/110", hue: "330", tint: "clamp((pH-8.2)/1.8,0,1)", drops: "1", label: "Acid with phenolphthalein" },
      analysis: [number("Use sample {sample}. What is the concentration of the acid?", "Ca", "M", "4%", "Ca = (0.100 × equivalence volume) ÷ 25.0.", G), number("Use sample {sample}. What is the acid's pKa?", "pKa", "", "0.2", "Read the pH at half the equivalence volume.", G),
        text("Phenolphthalein turns pink between about pH 8.2 and 10. Why is it a good indicator for this titration?", "The steep part of the curve passes through that range, and the equivalence point is basic."), text("How would the start of the curve and the equivalence pH differ for a strong acid of the same concentration?", "It would start at a lower pH and reach equivalence at pH 7, with the same equivalence volume.")]
    },
    {
      id: "spectro", kind: "experiment", title: "Beer's law: concentration of a dye", subject: "Chemistry", minutes: 45,
      objectives: ["Build a calibration line from known solutions.", "Use it to find an unknown concentration.", "See how path length affects absorbance."],
      background: "A colored solution absorbs light. The spectrophotometer reports absorbance, A, which has no units.\n\nThe Beer–Lambert law says A = εbc, where ε is a constant for the dye at this wavelength, b is the path length through the solution and c is the concentration. With ε and b fixed, absorbance is proportional to concentration.\n\nSo you measure solutions of known concentration, draw a line through the points, and use the line to work out the unknown.",
      limits: "Real instruments stop following a straight line at high absorbance. This model doesn't show that.",
      steps: ["Choose the known solutions and a 1 cm path length. Take readings at six or more concentrations.", "Graph absorbance against concentration and add a line through zero.", "Switch to the unknown. Take three readings.", "Use the slope of your line to work out the unknown's concentration.", "Test one concentration at two path lengths."],
      prelab: [choice("A calibration line has a slope of 0.020 per µM. A sample has an absorbance of 0.50. What is its concentration?", ["0.010 µM", "2.5 µM", "25 µM", "40 µM"], 2, "0.50 ÷ 0.020 = 25 µM.")],
      predict: "If you double the path length, what happens to the absorbance?", minRows: 10,
      hidden: [{ id: "cu", label: "Unknown concentration", unit: "µM" }], samples: [{ cu: 12.5 }, { cu: 17 }, { cu: 21.5 }, { cu: 26 }, { cu: 31.5 }, { cu: 37 }],
      consts: { eps: 0.024 },
      inputs: [{ id: "what", label: "Solution", options: [{ label: "Known", value: 0 }, { label: "Unknown", value: 1 }], value: 0 }, { id: "c", label: "Known concentration", unit: "µM", min: 0, max: 50, step: 2.5, value: 10 }, { id: "b", label: "Path length", options: [{ label: "0.5 cm", value: 0.5 }, { label: "1 cm", value: 1 }], value: 1 }],
      calc: [{ id: "conc", expr: "if(what==1,cu,c)" }], outputs: [{ id: "A", label: "Absorbance", unit: "", expr: "eps*b*conc", noise: "0.006", digits: 3, min: 0 }],
      graph: { x: "c", y: "A" }, scene: { type: "cuvette", tint: "conc/50", hue: "215", width: "b" },
      analysis: [number("Use sample {sample}. What is the concentration of the unknown?", "cu", "µM", "6%", "Unknown's absorbance ÷ slope of the calibration line.", G), choice("Why use a calibration line rather than a single known solution?", ["It averages out scatter and shows whether the relationship is a straight line", "It makes the instrument more sensitive", "It changes the wavelength", "It isn't better, only traditional"], 0, "One point can't show scatter or curvature.", G), text("Your graph shows the unknown's readings at whatever concentration the slider was on. Why must you leave those points out of the calibration line?", "The slider's value isn't the unknown's concentration, so those points would pull the line off.")]
    },
    {
      id: "gas", kind: "experiment", title: "Gas laws and absolute zero", subject: "Chemistry", minutes: 45,
      objectives: ["Find how pressure depends on volume and temperature.", "Estimate absolute zero by extending a line.", "Calculate the amount of gas in a container."],
      background: "The ideal gas law, PV = nRT, links pressure, volume, amount and temperature. T has to be in kelvins.\n\nHold the temperature steady and pressure is inversely proportional to volume (Boyle's law). Hold the volume steady and pressure rises in a straight line with temperature. Extend that line back to zero pressure and it points to absolute zero.\n\nR = 8.314 L·kPa/(mol·K).",
      limits: "The model is an ideal gas: molecules have no size and don't attract each other. That's a good match at these pressures.",
      steps: ["Set the temperature to 25 °C. Take readings at six or more volumes.", "Graph pressure against volume. Then add a column for 1/V and graph pressure against that.", "Set the volume to 2 L. Take readings at six or more temperatures.", "Graph pressure against temperature. Use the line's equation to find where the pressure would be zero."],
      prelab: [choice("What is 25 °C in kelvins?", ["−248 K", "25 K", "248 K", "298 K"], 3, "Add 273.15.")],
      predict: "What will the pressure do if you halve the volume?", minRows: 12,
      hidden: [{ id: "n", label: "Amount of gas", unit: "mol" }], samples: [{ n: 0.05 }, { n: 0.065 }, { n: 0.08 }, { n: 0.095 }, { n: 0.11 }, { n: 0.125 }],
      inputs: [{ id: "V", label: "Volume", unit: "L", min: 1, max: 5, step: 0.25, value: 2 }, { id: "T", label: "Temperature", unit: "°C", min: -50, max: 150, step: 5, value: 25 }],
      outputs: [{ id: "P", label: "Pressure", unit: "kPa", expr: "n*8.314*(T+273.15)/V", noise: "0.8%", digits: 1 }],
      graph: { x: "V", y: "P" }, scene: { type: "piston", volume: "V/5", temp: "(T+273.15)/425", count: "n*400" },
      analysis: [number("Use sample {sample}. How many moles of gas are in the container?", "n", "mol", "6%", "n = PV/RT for any reading, or use the slope of P against 1/V.", G), number("From your graph of pressure against temperature, what is absolute zero in °C?", -273.15, "°C", "20", "Set P = 0 in the line's equation and solve for T.", G), text("Why does the pressure rise with temperature? Answer in terms of molecules.", "They move faster, so they hit the walls harder and more often.")]
    },
    {
      id: "market", kind: "experiment", title: "Supply, demand and a sales tax", subject: "Economics", minutes: 40,
      objectives: ["Predict how a shift in supply or demand changes price and quantity.", "Show who bears a tax.", "Relate the size of a tax to the revenue it raises."],
      background: "In a competitive market, price settles where the quantity buyers want equals the quantity sellers offer.\n\nIn this market for lunch specials, a change in buyers' income shifts demand, and a change in sellers' costs shifts supply. A tax on each sale puts a gap between what buyers pay and what sellers keep.\n\nThe solid lines show the market now. The dashed lines show it with no shifts.",
      limits: "The curves are straight lines and the market is perfectly competitive. Real markets adjust over time.",
      steps: ["Take a reading with everything at zero. This is the starting equilibrium.", "Change only income. Take three readings.", "Return income to zero and change only costs. Take three readings.", "Set both to zero. Raise the tax from $0 to $9 in steps and take a reading each time.", "Graph tax revenue against the tax."],
      prelab: [choice("Costs go up for every seller. Which curve shifts?", ["Demand", "Supply", "Both", "Neither"], 1, "Costs change what sellers are willing to offer at each price.")],
      predict: "If the government adds a $2 tax, will the price buyers pay go up by exactly $2?", minRows: 12,
      inputs: [{ id: "inc", label: "Change in buyers' income", unit: "%", min: -20, max: 20, step: 5, value: 0 }, { id: "cost", label: "Change in cost per meal", unit: "$", min: -2, max: 4, step: 0.5, value: 0 }, { id: "tax", label: "Tax per meal", unit: "$", min: 0, max: 10, step: 0.5, value: 0 }],
      calc: [{ id: "a", expr: "200+2*inc" }, { id: "Ps", expr: "(a+60+15*cost-10*tax)/25" }],
      outputs: [{ id: "Pb", label: "Price buyers pay", unit: "$", expr: "Ps+tax", digits: 2 }, { id: "Pk", label: "Price sellers keep", unit: "$", expr: "Ps", digits: 2 }, { id: "Q", label: "Meals sold", unit: "per day", expr: "max(0,a-10*Pb)", digits: 0 }, { id: "rev", label: "Tax revenue", unit: "$ per day", expr: "tax*Q", digits: 0 }],
      graph: { x: "tax", y: "rev" }, scene: { type: "none" },
      curves: { title: "The market for lunch specials", x: { id: "q", label: "Meals per day", min: 0, max: 200 }, y: { label: "Price", unit: "$", min: 0, max: 24 }, mark: { x: "Q", y: "Pb", label: "Buyers pay" }, lines: [{ label: "Demand", expr: "(a-q)/10" }, { label: "Supply plus tax", expr: "(q+60+15*cost)/15+tax" }, { label: "Demand at the start", expr: "(200-q)/10", dashed: true }, { label: "Supply at the start", expr: "(q+60)/15", dashed: true }] },
      analysis: [number("With no change in income or cost, what is the equilibrium price?", 10.4, "$", "0.02", "Read it directly with everything set to zero.", G), choice("In this market, who bears more of a tax?", ["Buyers", "Sellers", "They split it evenly", "The government"], 0, "Buyers pay 60% of it here. Supply responds more to price than demand does, so buyers have less room to walk away.", G), choice("As the tax rises, what happens to the number of meals sold?", ["It rises", "It falls", "It stays the same"], 1, "The higher price to buyers and the lower price to sellers both cut sales.", G), text("Each step up in the tax adds less revenue than the one before. Why?", "Fewer meals are sold as the tax goes up, so each extra dollar of tax is collected on fewer sales.")]
    },
    {
      id: "loan", kind: "experiment", title: "What a loan really costs", subject: "Business and personal finance", minutes: 30,
      objectives: ["Compare loans by monthly payment and by total cost.", "Explain how the length of a loan changes the interest paid."],
      background: "Most car and home loans are paid off in equal monthly payments. Each payment covers that month's interest, and the rest reduces what you owe.\n\nA longer loan has a smaller payment, which can make it look cheaper. This lab lets you see what it costs overall.",
      limits: "The model leaves out fees, insurance, down payments and taxes. It's for learning, not for choosing a real loan.",
      steps: ["Set the loan to $20,000 at 7% for 5 years and take a reading.", "Change only the length. Take a reading at every length from 1 to 10 years.", "Graph total interest against length.", "Go back to 5 years. Change only the rate and take six readings.", "Find two different loans with nearly the same monthly payment. Compare their total interest."],
      prelab: [choice("Two loans have the same amount and rate. One is for 3 years and one is for 6. Which has the higher monthly payment?", ["The 3-year loan", "The 6-year loan", "They're the same"], 0, "The same debt is paid back in fewer payments.")],
      predict: "If you double the length of a loan, does the total interest double?", minRows: 12,
      inputs: [{ id: "P", label: "Amount borrowed", unit: "$", min: 1000, max: 50000, step: 1000, value: 20000 }, { id: "apr", label: "Interest rate", unit: "% a year", min: 1, max: 30, step: 0.5, value: 7 }, { id: "yrs", label: "Length", unit: "years", min: 1, max: 10, step: 1, value: 5 }],
      calc: [{ id: "r", expr: "apr/1200" }, { id: "k", expr: "12*yrs" }, { id: "pay", expr: "P*r/(1-(1+r)^(-k))" }],
      outputs: [{ id: "M", label: "Monthly payment", unit: "$", expr: "pay", digits: 2 }, { id: "I", label: "Total interest", unit: "$", expr: "pay*k-P", digits: 0 }, { id: "C", label: "Total paid", unit: "$", expr: "pay*k", digits: 0 }],
      graph: { x: "yrs", y: "I" }, scene: { type: "none" },
      analysis: [number("What is the monthly payment on $20,000 at 7% for 5 years?", 396.02, "$", "0.5", "Read it directly from the lab.", G), number("How much more interest do you pay on that loan over 10 years than over 5?", 4105, "$", "15", "Subtract the 5-year total interest from the 10-year total interest.", G), text("A dealer offers to lower your payment by stretching the loan from 4 years to 7. What would you want to know before agreeing?", "The total interest under each, and whether the car will be worth less than what's owed.")]
    },
    {
      id: "epidemic", kind: "overtime", title: "Outbreak: how vaccination changes an epidemic", subject: "Public health", minutes: 45,
      objectives: ["Describe the shape of an epidemic curve.", "Test how contagiousness and vaccination change its peak.", "Find the vaccination level that prevents an outbreak."],
      background: "The SIR model divides a population into three groups: people who can catch a disease (susceptible), people who have it and can spread it (infectious), and people who have recovered or are immune.\n\nR₀ is the average number of people one case infects when nobody is immune. An outbreak can't take off if, on average, each case infects fewer than one other person. That happens once the immune share of the population passes 1 − 1/R₀.\n\nThis town has 10,000 people. On day 0, 10 of them are infectious.",
      limits: "The model mixes everyone evenly, gives lasting immunity and assumes the vaccine always works. Real outbreaks depend on age, behavior and place. Don't use it to predict one.",
      steps: ["Run the model with R₀ at 3 and no vaccination. Record the peak number of infectious people and the day it happens.", "Raise R₀ and run it again. Then lower it.", "Return R₀ to 3. Raise vaccination in steps of 10% and record the peak each time.", "Find the lowest vaccination level at which the number of infectious people never rises."],
      prelab: [choice("R₀ is 4. What share of people must be immune to prevent an outbreak?", ["25%", "50%", "75%", "100%"], 2, "1 − 1/4 = 0.75.")],
      predict: "If half the town is vaccinated, will the peak be half as high?", minRows: 8,
      inputs: [{ id: "R0", label: "R₀", min: 0.5, max: 12, step: 0.5, value: 3 }, { id: "days", label: "Days infectious", min: 2, max: 14, step: 1, value: 7 }, { id: "vac", label: "Vaccinated", unit: "%", min: 0, max: 95, step: 5, value: 0 }],
      consts: { N: 10000 }, time: { label: "Day", unit: "days", end: 180 },
      stocks: [{ id: "S", label: "Susceptible", unit: "people", init: "(N-10)*(1-vac/100)", rate: "-R0/days*S*I/N", min: 0, digits: 0 }, { id: "I", label: "Infectious", unit: "people", init: "10", rate: "R0/days*S*I/N-I/days", min: 0, digits: 0 }, { id: "R", label: "Recovered or immune", unit: "people", init: "(N-10)*vac/100", rate: "I/days", min: 0, digits: 0 }],
      analysis: [number("With R₀ at 3, what share of people must be immune to prevent an outbreak?", 66.7, "%", "1.5", "1 − 1/3 = 66.7%.", G), choice("Raising vaccination from 0% to 40% does what to the epidemic curve?", ["Lowers the peak and delays it", "Lowers the peak and brings it sooner", "Leaves the peak alone", "Raises the peak"], 0, "Fewer people can catch it, so it spreads more slowly and never gets as high.", G), text("The epidemic ends before everyone has been infected. Why?", "As people become immune, each case meets fewer susceptible people, so each infects fewer than one other on average."), text("Name one way real life differs from this model, and say how it would change the curve.", "Any sensible limit with its effect, such as people staying home when cases rise, which would lower and spread out the peak.")]
    },
    {
      id: "glucose", kind: "overtime", title: "Blood glucose after a meal", subject: "Nutrition and health", minutes: 45,
      objectives: ["Describe how blood glucose and insulin change after eating.", "Compare how the amount and type of carbohydrate affect the response.", "Explain what happens when insulin release is reduced."],
      background: "After a meal, carbohydrate is digested to glucose and absorbed into the blood. As blood glucose rises, the pancreas releases insulin, which moves glucose into cells. Glucose then drifts back toward its fasting level.\n\nFiber, fat and protein slow digestion, so glucose arrives more gradually.\n\nIn this lab you choose a meal and one of two people: one with a typical insulin response, and one whose body releases much less insulin and responds to it less.",
      limits: "This is a teaching model tuned to typical patterns, not a medical tool. Real people vary a lot. Don't use it to make decisions about anyone's health or diet.",
      steps: ["Run a 75 g meal with fast absorption for the typical person. Record the peak glucose, when it happens and the value at 120 minutes.", "Repeat with slow absorption.", "Repeat with 30 g and with 120 g.", "Run the same meals for the person with reduced insulin.", "Compare the insulin curves for the two people."],
      prelab: [choice("Which hormone lowers blood glucose?", ["Glucagon", "Insulin", "Adrenaline", "Cortisol"], 1, "Insulin moves glucose into cells. The others raise it."), choice("What does soluble fiber do to a meal's glucose response?", ["Speeds up absorption", "Slows absorption", "Stops absorption completely", "Has no effect"], 1, "It forms a gel that slows emptying and absorption.")],
      predict: "How will slow absorption change the height and the timing of the peak?", minRows: 8,
      inputs: [{ id: "carb", label: "Carbohydrate", unit: "g", min: 0, max: 120, step: 15, value: 75 }, { id: "slow", label: "Absorption", options: [{ label: "Fast (juice, white bread)", value: 0 }, { label: "Slow (beans, whole grain, added fat)", value: 1 }], value: 0 }, { id: "who", label: "Person", options: [{ label: "Typical insulin response", value: 0 }, { label: "Reduced insulin response", value: 1 }], value: 0 }],
      calc: [{ id: "fast", expr: "if(who==1,140,88)" }, { id: "ka", expr: "if(slow==1,0.016,0.045)" }, { id: "kb", expr: "if(slow==1,0.022,0.045)" }, { id: "basal", expr: "if(who==1,10,7)" }, { id: "want", expr: "basal+if(who==1,0.22,1.5)*max(0,G-fast)" }],
      time: { label: "Time", unit: "minutes", end: 300 },
      stocks: [{ id: "gut1", label: "In the stomach", unit: "g", init: "carb", rate: "-ka*gut1", hide: true }, { id: "gut2", label: "In the intestine", unit: "g", init: "0", rate: "ka*gut1-kb*gut2", hide: true }, { id: "G", label: "Blood glucose", unit: "mg/dL", init: "if(who==1,140,88)", rate: "if(who==1,2.6,3.7)*kb*gut2-if(who==1,0.0035,0.012)*(G-fast)-if(who==1,0.0002,0.0006)*max(0,X-basal)*G", digits: 0 }, { id: "X", label: "Insulin", unit: "µU/mL", init: "if(who==1,10,7)", rate: "0.07*(want-X)", digits: 0 }],
      analysis: [choice("How does slow absorption change the glucose curve for the same amount of carbohydrate?", ["Higher and earlier peak", "Lower and later peak", "Lower and earlier peak", "No change"], 1, "The same glucose arrives over a longer time, so insulin keeps up with it.", G), choice("Compared with the typical person, the person with a reduced insulin response has:", ["A lower peak that falls quickly", "A higher peak that falls slowly", "The same curve, shifted later", "No rise in glucose"], 1, "With less insulin and a weaker response to it, glucose leaves the blood slowly.", G), text("Follow the insulin curve. Does it peak before, with or after glucose? What does that tell you about cause and effect?", "Shortly after: rising glucose triggers insulin release, which then brings glucose down."), text("The two people differ even before eating. Describe the difference and explain it.", "Fasting glucose is higher in the second person, because less effective insulin leaves more glucose in the blood between meals.")]
    },
    {
      id: "dosing", kind: "overtime", title: "Repeated doses: finding a half-life", subject: "Pharmacology and math", minutes: 40,
      objectives: ["Read a half-life from a graph.", "Explain why repeated doses build up to a steady level.", "Predict the effect of a missed dose or a shorter interval."],
      background: "The body removes many drugs at a rate proportional to how much is present. The time for the amount to fall by half is the half-life.\n\nWhen doses repeat before the last one is gone, the drug builds up. It levels off when the amount removed between doses equals the amount given, after about four to five half-lives.\n\nThe drug in this lab is made up.",
      limits: "The model treats the body as one well-mixed container. It's for learning about exponential decay, not for dosing decisions.",
      steps: ["Give one dose (set the interval to 72 hours). Record the concentration at several times.", "Find the time it takes the concentration to halve. Check it from two different starting points.", "Set the interval to 8 hours and run it again. When does the peak stop rising?", "Double the dose. What changes, and what doesn't?"],
      prelab: [choice("A drug has a half-life of 6 hours. What fraction is left after 24 hours?", ["1/4", "1/8", "1/16", "None"], 2, "24 hours is four half-lives: ½ × ½ × ½ × ½ = 1/16.")],
      predict: "If you double each dose, will it reach a steady level sooner?", minRows: 8,
      hidden: [{ id: "half", label: "Half-life", unit: "hours" }], samples: [{ half: 4 }, { half: 5 }, { half: 6 }, { half: 8 }, { half: 10 }, { half: 12 }],
      inputs: [{ id: "dose", label: "Dose", unit: "mg", min: 50, max: 500, step: 50, value: 200 }, { id: "gap", label: "Hours between doses", unit: "h", min: 4, max: 72, step: 4, value: 72 }],
      calc: [], time: { label: "Time", unit: "hours", end: 72, substeps: 24 }, consts: { vol: 40 },
      stocks: [{ id: "D", label: "Drug in the body", unit: "mg", init: "0", rate: "dose*pulse(t,0,0.5,gap)/0.5-ln(2)/half*D", hide: true }],
      outputs: [{ id: "conc", label: "Concentration", unit: "mg/L", expr: "D/vol", digits: 2 }],
      analysis: [number("Use sample {sample}. What is the drug's half-life?", "half", "hours", "10%", "Measure the time from any concentration to half of it, after the dose has gone in.", G), choice("You double the dose. The time to reach a steady level:", ["Halves", "Stays the same", "Doubles"], 1, "It depends on the half-life. The level itself doubles.", G), text("The next dose is missed. Use your half-life to describe what happens.", "The concentration keeps halving each half-life, and it takes several doses to get back to the steady range.")]
    },
    {
      id: "fishery", kind: "overtime", title: "Managing a fishery", subject: "Environmental science", minutes: 45,
      objectives: ["Describe logistic growth.", "Find the largest catch a population can sustain.", "Explain why a fishery can collapse suddenly."],
      background: "A small population grows quickly because there's plenty of food and space. As it nears the carrying capacity, K, growth slows to zero. This is logistic growth: growth per year = rN(1 − N/K).\n\nFishing removes a fixed number each year. If the catch is smaller than the growth, the population holds steady. If it's larger, the population shrinks.\n\nGrowth is fastest when the population is at half of K. That sets the largest catch the fishery can sustain, called the maximum sustainable yield.",
      limits: "The model leaves out weather, age, other species and luck. Real fisheries are managed well below the maximum because the numbers are uncertain.",
      steps: ["Set the catch to 0 and start at 1,000 fish. Find the carrying capacity.", "Start at the carrying capacity. Raise the catch in steps and record the population after 50 years.", "Find the largest catch that lasts 50 years.", "Use that catch, but start with only 3,000 fish. What happens?"],
      prelab: [choice("When does a logistic population grow fastest?", ["When it's very small", "At half the carrying capacity", "At the carrying capacity", "Growth never changes"], 1, "N(1 − N/K) is largest at N = K/2.")],
      predict: "What will happen if the catch is only slightly above the maximum sustainable yield?", minRows: 8,
      hidden: [{ id: "r", label: "Growth rate", unit: "per year" }], samples: [{ r: 0.32 }, { r: 0.4 }, { r: 0.48 }, { r: 0.56 }, { r: 0.64 }, { r: 0.72 }], consts: { K: 10000 },
      inputs: [{ id: "N0", label: "Starting population", unit: "fish", min: 500, max: 10000, step: 500, value: 1000 }, { id: "H", label: "Yearly catch", unit: "fish", min: 0, max: 2500, step: 50, value: 0 }],
      time: { label: "Year", unit: "years", end: 50 },
      stocks: [{ id: "N", label: "Fish population", unit: "fish", init: "N0", rate: "r*N*(1-N/K)-H*min(1,N/20)", min: 0, digits: 0 }],
      analysis: [number("What is the carrying capacity of this fishery?", 10000, "fish", "2%", "With no fishing, the population levels off there.", G), number("Use sample {sample}. What is the maximum sustainable yield?", "r*K/4", "fish per year", "8%", "It's rK/4: the growth when the population is at half of K.", G), text("A manager sets the catch right at the maximum sustainable yield. Why is that risky?", "Any bad year pushes the population below K/2, where growth is slower, so the same catch drives it to collapse.")]
    },
    {
      id: "genetics", kind: "sampling", title: "Genetic crosses and chi-square", subject: "Biology", minutes: 45,
      objectives: ["Predict offspring ratios from parents' genotypes.", "Use chi-square to compare observed counts with expected ones.", "Explain why small samples can mislead."],
      background: "In peas, purple flowers (P) are dominant over white (p), and tall plants (T) are dominant over short (t). The two genes are on different chromosomes, so they're inherited independently.\n\nEach sample is a cross between two parents whose genotypes you don't know. The ratio of offspring tells you what the parents were. For example, PpTt × PpTt gives a 9:3:3:1 ratio, while PpTt × pptt gives 1:1:1:1.\n\nCounts never match a ratio exactly. A chi-square test tells you whether the difference is about what chance would produce. A p-value below 0.05 means the ratio is a poor fit.",
      limits: "The model assumes every seed grows, no linkage and no new mutations.",
      steps: ["Grow 20 offspring. Do the counts suggest a clear ratio?", "Grow 500 or more. Compare the counts.", "Type a ratio you think fits, and read the chi-square result.", "Try at least one other ratio to rule it out."],
      prelab: [choice("Two Pp parents are crossed. What share of offspring have white flowers?", ["None", "1/4", "1/2", "3/4"], 1, "Only pp is white: ½ × ½ = ¼."), choice("A chi-square test gives p = 0.60. What do you conclude?", ["The ratio is a good fit", "The ratio is wrong", "The ratio is proven", "The experiment failed"], 0, "The difference is well within chance. That supports the ratio, though it doesn't prove it.")],
      predict: "How close do you expect 20 offspring to come to the true ratio?", minRows: 3,
      hidden: [{ id: "a", label: "Chance of purple" }, { id: "b", label: "Chance of tall" }], samples: [{ a: 0.75, b: 0.75 }, { a: 0.5, b: 0.5 }, { a: 0.75, b: 0.5 }, { a: 0.5, b: 0.75 }],
      inputs: [{ id: "n", label: "Offspring to grow", min: 10, max: 2000, step: 10, value: 20 }],
      draw: { type: "counts", n: "n", categories: [{ id: "pt1", label: "Purple, tall", p: "a*b" }, { id: "pt2", label: "Purple, short", p: "a*(1-b)" }, { id: "pt3", label: "White, tall", p: "(1-a)*b" }, { id: "pt4", label: "White, short", p: "(1-a)*(1-b)" }] },
      analysis: [number("Use sample {sample}. What percentage of offspring should be white and short, in the long run?", "100*(1-a)*(1-b)", "%", "2.5", "Combine a large number of offspring, then match them to a ratio.", G), text("What are the most likely genotypes of the two parents in your sample? Explain using your chi-square results.", "Names a cross consistent with the ratio: 9:3:3:1 PpTt × PpTt; 1:1:1:1 PpTt × pptt; 3:3:1:1 PpTt × Pptt; 3:1:3:1 PpTt × ppTt. Equivalent crosses such as Pptt × ppTt for 1:1:1:1 are also correct."), text("Why did you need more than 20 offspring?", "With small samples, chance alone can produce counts far from the true ratio, so several ratios fit.")]
    },
    {
      id: "sampling", kind: "sampling", title: "Sampling distributions", subject: "Statistics", minutes: 40,
      objectives: ["Describe how sample means vary from sample to sample.", "Relate sample size to the spread of sample means.", "See the central limit theorem at work."],
      background: "A city wants to know its average commute. Commutes are skewed: most are short and a few are very long. The true mean is 28 minutes, with a standard deviation of 16.\n\nEach sample you draw gives a slightly different mean. If you draw many samples, their means form a sampling distribution. Its standard deviation is called the standard error, and it should be close to σ/√n.\n\nThe central limit theorem says that for large samples, this distribution is close to normal, even when the population isn't.",
      limits: "Every draw is a perfectly random sample. Real surveys also have people who don't answer and questions that mislead.",
      steps: ["Draw one sample of 5. Look at the histogram of commutes.", "Draw 25 more samples of 5, twice. Look at the histogram of means.", "Start over with samples of 25, then 100.", "Compare the spread of the means with σ/√n each time."],
      prelab: [choice("The population's standard deviation is 16. What is the standard error for samples of 64?", ["0.25", "2", "4", "16"], 1, "16/√64 = 2.")],
      predict: "Will the histogram of sample means be skewed like the population?", minRows: 25,
      inputs: [{ id: "n", label: "People in each sample", min: 1, max: 200, step: 1, value: 5 }],
      draw: { type: "numbers", n: "n", shape: "skewed", mean: "28", sd: "16", label: "Commute", unit: "minutes", digits: 1 },
      analysis: [number("What should the standard error be for samples of 100?", 1.6, "minutes", "0.05", "16/√100 = 1.6.", G), choice("To cut the standard error in half, you need a sample that is:", ["Twice as large", "Four times as large", "Half as large", "Ten times as large"], 1, "The standard error falls with the square root of n.", G), text("Compare the shape of the means for samples of 5 and of 100. How does this show the central limit theorem?", "With 5 the means are still skewed; with 100 they're close to a symmetric bell shape, though the population is skewed.")]
    },
    {
      id: "minerals", kind: "unknowns", title: "Identify an unknown mineral", subject: "Geology", minutes: 40, noun: "mineral",
      objectives: ["Use physical properties to identify a mineral.", "Choose tests that rule out the most possibilities."],
      background: "Color alone is a poor guide to a mineral, because impurities change it. Geologists rely on properties that stay the same: hardness, streak, luster, how the mineral breaks, density and how it reacts with acid.\n\nHardness uses the Mohs scale, from 1 (talc) to 10 (diamond). A fingernail is about 2.5, a copper coin about 3 and glass about 5.5.",
      limits: "Real specimens are messier than this table. They can be weathered, mixed with other minerals or too small to test.",
      steps: ["Run one test and compare the result with the reference table.", "Pick the next test to rule out as many of the remaining minerals as you can.", "Stop when only one mineral fits.", "Repeat with two more samples."],
      prelab: [choice("A mineral scratches a copper coin but not glass. Its hardness is about:", ["1 to 2", "3 to 5.5", "6 to 7", "Above 8"], 1, "It's harder than copper (about 3) and softer than glass (about 5.5).")],
      predict: "Which single test do you think will narrow the list the most?", minRows: 3,
      tests: [{ id: "hard", label: "Hardness", how: "Scratch it with a fingernail, a copper coin and glass." }, { id: "streak", label: "Streak", how: "Rub it on an unglazed tile and look at the powder." }, { id: "luster", label: "Luster", how: "Look at how the surface reflects light." }, { id: "breaks", label: "Cleavage or fracture", how: "Look at how it breaks." }, { id: "acid", label: "Dilute acid", how: "Put a drop of dilute hydrochloric acid on it." }, { id: "sg", label: "Specific gravity", how: "Weigh it in air and in water." }],
      specimens: [
        { name: "Quartz", results: { hard: "7", streak: "White", luster: "Glassy", breaks: "No cleavage; curved fracture", acid: "No reaction", sg: "2.65" } },
        { name: "Calcite", results: { hard: "3", streak: "White", luster: "Glassy", breaks: "Three directions, not at 90°", acid: "Fizzes strongly", sg: "2.7" } },
        { name: "Halite", results: { hard: "2 to 2.5", streak: "White", luster: "Glassy", breaks: "Three directions at 90° (cubes)", acid: "No reaction", sg: "2.2" } },
        { name: "Gypsum", results: { hard: "2", streak: "White", luster: "Glassy to silky or pearly", breaks: "One perfect direction", acid: "No reaction", sg: "2.3" } },
        { name: "Fluorite", results: { hard: "4", streak: "White", luster: "Glassy", breaks: "Four directions (octahedra)", acid: "No reaction", sg: "3.2" } },
        { name: "Pyrite", results: { hard: "6 to 6.5", streak: "Greenish black", luster: "Metallic", breaks: "No clear cleavage; uneven fracture", acid: "No reaction", sg: "5.0" } },
        { name: "Galena", results: { hard: "2.5", streak: "Lead gray", luster: "Metallic", breaks: "Three directions at 90° (cubes)", acid: "No visible fizzing", sg: "7.6" } },
        { name: "Hematite", results: { hard: "5 to 6.5", streak: "Reddish brown", luster: "Metallic or earthy", breaks: "No cleavage", acid: "No reaction", sg: "5.3" } }],
      analysis: [{ type: "specimen", prompt: "Which mineral is sample {sample}?", why: "Compare every test result with the reference table.", canvas: true }, text("Which test ruled out the most minerals for your sample? Explain.", "Depends on the sample; the reasoning should name the minerals each result ruled out."), text("Why isn't color one of the tests?", "Impurities and weathering change it, and many minerals share the same colors.")]
    },
    {
      id: "bacteria", kind: "unknowns", title: "Identify an unknown bacterium", subject: "Microbiology", minutes: 45, noun: "culture",
      objectives: ["Use a Gram stain to choose the next tests.", "Identify a bacterium from biochemical results.", "Explain what each test detects."],
      background: "Microbiologists identify bacteria by narrowing the list step by step. The Gram stain comes first, because it decides which tests make sense next.\n\nGram-positive cocci are usually split by the catalase test, then by coagulase or bile esculin. Gram-negative rods are split by oxidase and by whether they ferment lactose, then by tests such as indole and urease.\n\nThis lab uses typical results.",
      limits: "Real strains vary, and results depend on technique. Laboratories confirm identifications with more tests or with instruments.",
      steps: ["Start with the Gram stain.", "Choose the next test based on the result, and explain your choice in your notes.", "Continue until one organism fits. Use as few tests as you can.", "Repeat with two more cultures."],
      prelab: [choice("Which test separates Staphylococcus from Streptococcus and Enterococcus?", ["Oxidase", "Catalase", "Indole", "Urease"], 1, "Staphylococcus makes catalase and bubbles in hydrogen peroxide. The other two don't.")],
      predict: "Why does the Gram stain come first?", minRows: 4,
      tests: [{ id: "gram", label: "Gram stain", how: "Stain a smear and look at it under the microscope." }, { id: "cat", label: "Catalase", how: "Add hydrogen peroxide and watch for bubbles." }, { id: "coag", label: "Coagulase", how: "Mix with rabbit plasma and look for clotting." }, { id: "bile", label: "Bile esculin", how: "Grow on bile esculin agar and look for blackening." }, { id: "ox", label: "Oxidase", how: "Rub a colony on an oxidase strip." }, { id: "mac", label: "MacConkey agar", how: "Grow on MacConkey agar. Lactose fermenters turn pink." }, { id: "ind", label: "Indole", how: "Add Kovac's reagent to a tryptone broth culture." }, { id: "ure", label: "Urease", how: "Grow in urea medium and look for pink." }],
      specimens: (() => {
        const pos = "Not useful here: for Gram-negative rods", cocci = "Not useful here: for Gram-positive cocci";
        return [
          { name: "Staphylococcus aureus", results: { gram: "Purple cocci in clusters", cat: "Bubbles (positive)", coag: "Clots (positive)", bile: "No blackening (negative)", ox: pos, mac: "No growth", ind: pos, ure: pos } },
          { name: "Staphylococcus epidermidis", results: { gram: "Purple cocci in clusters", cat: "Bubbles (positive)", coag: "No clot (negative)", bile: "No blackening (negative)", ox: pos, mac: "No growth", ind: pos, ure: pos } },
          { name: "Enterococcus faecalis", results: { gram: "Purple cocci in pairs and short chains", cat: "No bubbles (negative)", coag: "Not useful here: for catalase-positive cocci", bile: "Blackens (positive)", ox: pos, mac: "Not useful here: read for Gram-negative rods", ind: pos, ure: pos } },
          { name: "Streptococcus pyogenes", results: { gram: "Purple cocci in chains", cat: "No bubbles (negative)", coag: "Not useful here: for catalase-positive cocci", bile: "No blackening (negative)", ox: pos, mac: "No growth", ind: pos, ure: pos } },
          { name: "Escherichia coli", results: { gram: "Pink rods", cat: "Bubbles (positive)", coag: cocci, bile: cocci, ox: "No color change (negative)", mac: "Pink colonies", ind: "Red layer (positive)", ure: "No change (negative)" } },
          { name: "Klebsiella pneumoniae", results: { gram: "Pink rods", cat: "Bubbles (positive)", coag: cocci, bile: cocci, ox: "No color change (negative)", mac: "Pink, slimy colonies", ind: "No red layer (negative)", ure: "Slowly turns pink (positive)" } },
          { name: "Proteus mirabilis", results: { gram: "Pink rods", cat: "Bubbles (positive)", coag: cocci, bile: cocci, ox: "No color change (negative)", mac: "Colorless colonies", ind: "No red layer (negative)", ure: "Quickly turns pink (positive)" } },
          { name: "Pseudomonas aeruginosa", results: { gram: "Pink rods", cat: "Bubbles (positive)", coag: cocci, bile: cocci, ox: "Turns purple (positive)", mac: "Colorless colonies", ind: "No red layer (negative)", ure: "No change (negative)" } }];
      })(),
      analysis: [{ type: "specimen", prompt: "Which organism is culture {sample}?", why: "Follow the results from the Gram stain down.", canvas: true }, text("Draw your path as a list: each test, its result and what it ruled out.", "Starts with the Gram stain; each step rules out at least one organism."), text("Why would running every test on every culture be a poor approach in a real laboratory?", "It costs time and materials, and some tests don't apply or mislead for some groups.")]
    },
    {
      id: "source", kind: "scenario", title: "Where did that number come from?", subject: "Information literacy", minutes: 25,
      objectives: ["Trace a claim to its original source.", "Judge whether a source supports the claim made from it.", "Decide how to report a claim honestly."],
      background: "You're writing a paper on student sleep. A classmate sends you a post: \"Science proves it: 83% of college students are failing because of phones in bed.\"\n\nYou have an hour before the draft is due. Decide what to do. Each choice uses time and changes how confident you can be in what you write.\n\nThe post, the study and the people in this case are made up.",
      predict: "Before you start: what makes you trust or doubt this claim?",
      meters: [{ id: "time", label: "Minutes left", start: 60, min: 0, max: 60 }, { id: "sure", label: "Confidence you've earned", start: 10, min: 0, max: 100 }],
      nodes: [
        { id: "start", title: "The post", text: "The post has 40,000 shares and a graphic with a brain on it. It names no author and no study. What do you do first?", choices: [
          { text: "Use it. That many people wouldn't share something false.", to: "cited", feedback: "Shares measure how far a claim traveled. They don't show whether anyone checked it.", effects: { time: -2, sure: -5 } },
          { text: "Read the whole post again, closely, for signs it's reliable.", to: "stuck", feedback: "Staying on the page tells you only what the page wants you to know. Fact-checkers leave it quickly to see what others say.", effects: { time: -15 } },
          { text: "Search for the number and the topic to find where it started.", to: "news", feedback: "Good move. Tracing a claim back is faster than judging how a post looks.", effects: { time: -8, sure: 15 } }] },
        { id: "stuck", title: "Fifteen minutes later", text: "The post still names no source. The spelling is fine and the graphic looks professional. None of that tells you whether 83% is real.", choices: [
          { text: "Leave the page and search for the number.", to: "news", feedback: "Now you're moving toward the source.", effects: { time: -8, sure: 15 } },
          { text: "Give up on checking it and use it.", to: "cited", feedback: "You've spent time but have no better reason to trust it.", effects: { time: -2 } }] },
        { id: "news", title: "A news story", text: "A news site has a story headlined \"Phones in bed tied to poor sleep, study finds.\" It says 83% of the students surveyed used a phone in bed. It says nothing about failing. It links to the study.", choices: [
          { text: "Cite the news story for the 83% and stop here.", to: "partial", feedback: "Better than the post. But you're trusting the reporter's summary, and you haven't seen who was surveyed.", effects: { time: -3, sure: 15 } },
          { text: "Open the study.", to: "study", feedback: "The original is the only place to see what was measured.", effects: { time: -5, sure: 15 } }] },
        { id: "study", title: "The study", text: "The study surveyed 212 first-year students at one university. 83% said they used a phone in bed at least once that week. Those who used one for over an hour reported sleeping 24 minutes less, on average. The authors write that the survey can't show that phones caused it. Grades weren't measured.", choices: [
          { text: "Write: \"Phones in bed cause students to lose sleep and fail.\"", to: "over", feedback: "The study says it can't show cause, and it didn't measure grades.", effects: { time: -5, sure: -20 } },
          { text: "Write what the study found, who was surveyed and what it can't show.", to: "good", feedback: "Your sentence now matches the evidence.", effects: { time: -8, sure: 30 } },
          { text: "Check whether other studies found the same thing.", to: "review", feedback: "One survey at one school is a start. A review of many studies is stronger.", effects: { time: -12, sure: 15 } }] },
        { id: "review", title: "A review of many studies", text: "A library database turns up a review of 30 studies. It finds a small, consistent link between phone use at bedtime and shorter sleep. It says most of the studies are surveys, so the cause isn't settled.", choices: [
          { text: "Use the review for the main point and the survey as an example.", to: "best", feedback: "You've matched the strength of your claim to the strength of your evidence.", effects: { time: -10, sure: 25 } },
          { text: "Leave the topic out, since the cause isn't settled.", to: "dropped", feedback: "Uncertainty can be reported. \"Linked, but not proven to cause\" is a finding.", effects: { time: -2 } }] },
        { id: "cited", title: "Your draft comes back", end: "poor", text: "Your instructor writes: \"Where is this from? I can't find any study that says this.\" The claim mixed a real number with something nobody measured." },
        { id: "partial", title: "Your draft comes back", end: "fair", text: "Your instructor writes: \"83% of whom? One campus isn't all college students.\" The number was real, but the news story left out who was surveyed." },
        { id: "over", title: "Your draft comes back", end: "poor", text: "Your instructor opens the study and finds the line where the authors say they can't show cause. You had the right source and claimed more than it says." },
        { id: "dropped", title: "Your draft comes back", end: "fair", text: "Your instructor asks why there's nothing on phones. Nothing you wrote was wrong, but you left out good evidence." },
        { id: "good", title: "Your draft comes back", end: "good", text: "Your instructor writes: \"Clear about what the survey shows and doesn't.\" You traced the claim, read the source and reported it fairly." },
        { id: "best", title: "Your draft comes back", end: "best", text: "Your instructor writes: \"Excellent use of a review and an example.\" Your claim rests on 30 studies, and you've said how sure you can be." }],
      analysis: [choice("What did the study actually find?", ["83% of college students are failing", "83% of the students surveyed used a phone in bed that week", "Phones cause poor grades", "83% of students sleep too little"], 1, "The post attached the number to a claim the study never made.", G), text("List each source in your path. What did each one add, leave out or change?", "Compares the post, the news story and the study, noting where the claim changed."), text("Run the case again and make a different choice early on. What did it cost you or gain you?", "Refers to the time and confidence measures from both runs.")]
    },
    {
      id: "gravity-phet", kind: "embed", title: "Newton's law of gravitation (PhET)", subject: "Physics", minutes: 40, source: "Lab activity written for this library; the simulation is by PhET.",
      objectives: ["Test how gravitational force depends on mass and distance.", "Show that the force follows an inverse-square relationship."],
      background: "Newton's law of gravitation says the force between two objects is F = Gm₁m₂/d², where d is the distance between their centers.\n\nThe simulation is PhET's Gravity Force Lab. Drag the two spheres and change their masses, and it shows the force on each one. You'll record your readings in the table beside it.",
      limits: "The simulation shows the force between two spheres and nothing else. The force on each sphere is always the same size.",
      steps: ["Set both masses to 100 kg. Record the force at six distances. The table uses nanonewtons: 0.000 000 042 N is 42 nN.", "Add a column for 1/d² and graph the force against it.", "Set the distance to 4 m. Change mass 1 and record the force five times.", "Compare the two relationships."],
      prelab: [choice("If the distance doubles, the force becomes:", ["Half", "One quarter", "Double", "Four times as large"], 1, "The force depends on 1/d², and ½ squared is ¼.")],
      predict: "Which matters more: doubling one mass or halving the distance?", minRows: 10,
      embed: { url: "https://phet.colorado.edu/sims/html/gravity-force-lab/latest/gravity-force-lab_en.html", title: "Gravity Force Lab", credit: "PhET Interactive Simulations, University of Colorado Boulder (https://phet.colorado.edu)", license: "CC BY-NC 4.0", height: 520 },
      columns: [{ id: "m1", label: "Mass 1", unit: "kg" }, { id: "m2", label: "Mass 2", unit: "kg" }, { id: "d", label: "Distance", unit: "m" }, { id: "F", label: "Force", unit: "nN" }], graph: { x: "d", y: "F" },
      analysis: [choice("Halving the distance between the spheres makes the force:", ["Twice as large", "Four times as large", "Half as large", "The same"], 1, "1/(½)² = 4.", G), text("Use your graph of force against 1/d² to argue that the law is an inverse-square law.", "The points fall on a straight line through zero.")]
    }
  ];

  LABS.forEach((l) => { l.author = l.author || "Lab Builder starter library"; l.license = l.license || "CC BY 4.0"; });
  global.LabLibrary = { LABS };
})(typeof window !== "undefined" ? window : globalThis);
