const BaseAgent = require('./base-agent');

class InternetAgent extends BaseAgent {
  constructor(config) {
    super({
      ...config,
      agentName: 'InternetAgent',
      specialization: 'Public industry data analysis, market trends research, and competitive intelligence gathering'
    });

    this.researchCategories = {
      cloudMarket: 'cloud_market_trends',
      industryBenchmarks: 'industry_benchmarks',
      competitiveAnalysis: 'competitive_analysis',
      securityTrends: 'security_trends',
      costOptimization: 'cost_optimization_trends',
      technologyTrends: 'technology_trends',
      complianceUpdates: 'compliance_updates'
    };

    this.searchThresholds = {
      maxSearchResults: 10,
      relevanceScore: 0.7,
      freshnessLimit: 90 // days
    };
  }

  async analyze({ accountId, query, context, conversationId }) {
    this.logger.info(`Internet Agent analyzing public data for account ${accountId}`, { conversationId });

    try {
      // Determine research categories based on query and context
      const researchPlan = await this.createResearchPlan(query, context);
      
      // Gather public industry data
      const industryData = await this.gatherIndustryData(researchPlan);
      const marketTrends = await this.getMarketTrends(researchPlan);
      const competitiveInsights = await this.getCompetitiveInsights(researchPlan);
      const technologyTrends = await this.getTechnologyTrends(researchPlan);

      // Analyze gathered data using Bedrock
      const industryAnalysis = await this.analyzeIndustryData({
        accountId,
        industryData,
        marketTrends,
        competitiveInsights,
        technologyTrends,
        query,
        context
      });

      // Generate industry-informed recommendations
      const industryRecommendations = await this.generateIndustryRecommendations({
        accountId,
        analysis: industryAnalysis,
        industryData,
        context
      });

      return {
        agentName: this.agentName,
        timestamp: new Date().toISOString(),
        accountId,
        analysis: {
          researchPlan,
          industryData,
          marketTrends,
          competitiveInsights,
          technologyTrends,
          industryAnalysis,
          industryRecommendations
        },
        insights: this.extractIndustryInsights(industryAnalysis, industryRecommendations),
        recommendations: industryRecommendations.topRecommendations || [],
        riskFactors: this.identifyIndustryRisks(industryAnalysis),
        confidence: 0.82
      };

    } catch (error) {
      this.logger.error('Internet Agent analysis failed:', error);
      throw new Error(`Industry analysis failed: ${error.message}`);
    }
  }

  async createResearchPlan(query, context) {
    // Analyze query and context to determine what industry research is needed
    const keyWords = this.extractKeywords(query);
    const industryContext = this.determineIndustryContext(context);
    
    const researchAreas = [];

    // Determine research categories based on query content
    if (this.containsCostKeywords(keyWords)) {
      researchAreas.push(this.researchCategories.cloudMarket);
      researchAreas.push(this.researchCategories.costOptimization);
    }

    if (this.containsSecurityKeywords(keyWords)) {
      researchAreas.push(this.researchCategories.securityTrends);
      researchAreas.push(this.researchCategories.complianceUpdates);
    }

    if (this.containsPerformanceKeywords(keyWords)) {
      researchAreas.push(this.researchCategories.technologyTrends);
      researchAreas.push(this.researchCategories.industryBenchmarks);
    }

    // Always include competitive analysis for comprehensive view
    researchAreas.push(this.researchCategories.competitiveAnalysis);

    return {
      primaryQuery: query,
      researchAreas: [...new Set(researchAreas)], // Remove duplicates
      industryContext,
      keyWords,
      priority: this.determinePriority(keyWords),
      estimatedResearchTime: researchAreas.length * 30 // seconds
    };
  }

  extractKeywords(query) {
    const commonKeywords = {
      cost: ['cost', 'pricing', 'budget', 'savings', 'optimization', 'spend'],
      security: ['security', 'compliance', 'governance', 'vulnerability', 'threat'],
      performance: ['performance', 'latency', 'throughput', 'optimization', 'efficiency'],
      technology: ['cloud', 'aws', 'azure', 'gcp', 'serverless', 'containers', 'kubernetes'],
      industry: ['finance', 'healthcare', 'retail', 'manufacturing', 'government', 'education']
    };

    const foundKeywords = {};
    const queryLower = query.toLowerCase();

    Object.keys(commonKeywords).forEach(category => {
      foundKeywords[category] = commonKeywords[category].filter(keyword => 
        queryLower.includes(keyword)
      );
    });

    return foundKeywords;
  }

  determineIndustryContext(context) {
    // Analyze context to determine industry vertical
    if (!context) return 'general';

    const contextStr = JSON.stringify(context).toLowerCase();
    
    if (contextStr.includes('bank') || contextStr.includes('finance') || contextStr.includes('fintech')) {
      return 'financial_services';
    } else if (contextStr.includes('health') || contextStr.includes('medical') || contextStr.includes('hospital')) {
      return 'healthcare';
    } else if (contextStr.includes('retail') || contextStr.includes('ecommerce') || contextStr.includes('commerce')) {
      return 'retail';
    } else if (contextStr.includes('government') || contextStr.includes('public') || contextStr.includes('federal')) {
      return 'government';
    } else if (contextStr.includes('education') || contextStr.includes('university') || contextStr.includes('school')) {
      return 'education';
    }

    return 'general';
  }

  containsCostKeywords(keywords) {
    return keywords.cost && keywords.cost.length > 0;
  }

  containsSecurityKeywords(keywords) {
    return keywords.security && keywords.security.length > 0;
  }

  containsPerformanceKeywords(keywords) {
    return keywords.performance && keywords.performance.length > 0;
  }

  determinePriority(keywords) {
    const totalKeywords = Object.values(keywords).flat().length;
    if (totalKeywords > 5) return 'high';
    if (totalKeywords > 2) return 'medium';
    return 'low';
  }

  async gatherIndustryData(researchPlan) {
    try {
      const industryData = {};

      for (const researchArea of researchPlan.researchAreas) {
        try {
          const data = await this.fetchIndustryDataByCategory(researchArea, researchPlan);
          industryData[researchArea] = data;
        } catch (error) {
          this.logger.warn(`Failed to fetch data for ${researchArea}:`, error.message);
          industryData[researchArea] = { error: error.message, fallbackData: true };
        }
      }

      return industryData;

    } catch (error) {
      this.logger.warn('Failed to gather industry data, using fallback:', error.message);
      return this.getMockIndustryData(researchPlan);
    }
  }

  async fetchIndustryDataByCategory(category, researchPlan) {
    // This would typically use web scraping, APIs, or research databases
    // For now, we'll simulate with relevant mock data based on category
    
    switch (category) {
      case this.researchCategories.cloudMarket:
        return this.getCloudMarketData();
      
      case this.researchCategories.industryBenchmarks:
        return this.getIndustryBenchmarkData(researchPlan.industryContext);
      
      case this.researchCategories.competitiveAnalysis:
        return this.getCompetitiveAnalysisData();
      
      case this.researchCategories.securityTrends:
        return this.getSecurityTrendsData();
      
      case this.researchCategories.costOptimization:
        return this.getCostOptimizationTrendsData();
      
      case this.researchCategories.technologyTrends:
        return this.getTechnologyTrendsData();
      
      case this.researchCategories.complianceUpdates:
        return this.getComplianceUpdatesData();
      
      default:
        return { message: 'No specific data available for this category' };
    }
  }

  getCloudMarketData() {
    return {
      marketSize: '$500B by 2025',
      growthRate: '15.7% CAGR',
      marketShare: {
        aws: '32%',
        azure: '20%',
        gcp: '9%',
        others: '39%'
      },
      trends: [
        'Multi-cloud adoption increasing to 87% of enterprises',
        'Serverless computing growing at 25% annually',
        'Cloud-native technologies becoming standard',
        'Edge computing integration accelerating'
      ],
      keyDrivers: [
        'Digital transformation initiatives',
        'Remote work requirements',
        'Cost optimization pressure',
        'Scalability needs'
      ],
      source: 'Gartner Cloud Market Research 2024',
      lastUpdated: '2025-01-01'
    };
  }

  getIndustryBenchmarkData(industryContext) {
    const benchmarks = {
      general: {
        cloudSpendPercentage: '12%',
        averageCostPerWorkload: '$2,400/month',
        securityIncidentRate: '0.3 per 1000 workloads',
        uptimeTarget: '99.9%'
      },
      financial_services: {
        cloudSpendPercentage: '18%',
        averageCostPerWorkload: '$4,200/month',
        securityIncidentRate: '0.1 per 1000 workloads',
        uptimeTarget: '99.99%',
        complianceRequirements: ['PCI DSS', 'SOX', 'Basel III']
      },
      healthcare: {
        cloudSpendPercentage: '14%',
        averageCostPerWorkload: '$3,100/month',
        securityIncidentRate: '0.2 per 1000 workloads',
        uptimeTarget: '99.95%',
        complianceRequirements: ['HIPAA', 'HITECH', 'FDA 21 CFR Part 11']
      },
      retail: {
        cloudSpendPercentage: '16%',
        averageCostPerWorkload: '$2,800/month',
        securityIncidentRate: '0.4 per 1000 workloads',
        uptimeTarget: '99.9%',
        complianceRequirements: ['PCI DSS', 'GDPR', 'CCPA']
      }
    };

    return benchmarks[industryContext] || benchmarks.general;
  }

  getCompetitiveAnalysisData() {
    return {
      cloudProviders: {
        aws: {
          strengths: ['Market leader', 'Comprehensive service portfolio', 'Global presence'],
          weaknesses: ['Complex pricing', 'Steep learning curve'],
          marketPosition: 'Leader',
          recentUpdates: ['New graviton processors', 'Enhanced security services']
        },
        azure: {
          strengths: ['Microsoft integration', 'Hybrid cloud', 'Enterprise focus'],
          weaknesses: ['Service availability', 'Support quality varies'],
          marketPosition: 'Strong challenger',
          recentUpdates: ['OpenAI integration', 'Sustainability commitments']
        },
        gcp: {
          strengths: ['AI/ML capabilities', 'Data analytics', 'Competitive pricing'],
          weaknesses: ['Limited enterprise services', 'Smaller ecosystem'],
          marketPosition: 'Niche player',
          recentUpdates: ['Vertex AI enhancements', 'Multi-cloud offerings']
        }
      },
      industryTrends: [
        'Price competition intensifying',
        'Focus shifting to specialized services',
        'Sustainability becoming key differentiator',
        'Industry-specific solutions growing'
      ]
    };
  }

  getSecurityTrendsData() {
    return {
      topThreats2024: [
        'Ransomware attacks targeting cloud infrastructure',
        'Supply chain vulnerabilities',
        'Identity and access management breaches',
        'Misconfigured cloud resources'
      ],
      emergingTrends: [
        'Zero Trust architecture adoption',
        'AI-powered threat detection',
        'Cloud-native security tools',
        'Automated compliance monitoring'
      ],
      investmentPriorities: [
        'Identity and access management',
        'Data encryption and protection',
        'Security monitoring and SIEM',
        'Vulnerability management'
      ],
      regulatoryUpdates: [
        'EU AI Act implementation',
        'Enhanced GDPR enforcement',
        'New cybersecurity frameworks',
        'Industry-specific regulations'
      ]
    };
  }

  getCostOptimizationTrendsData() {
    return {
      topStrategies: [
        'Right-sizing resources based on utilization',
        'Reserved instance and savings plans adoption',
        'Automated scaling and scheduling',
        'Multi-cloud cost optimization'
      ],
      industryAverages: {
        wastedCloudSpend: '32%',
        costOptimizationPotential: '$2.1M annually per enterprise',
        averageSavings: '23% with proper optimization'
      },
      emergingTools: [
        'AI-powered cost optimization',
        'FinOps automation platforms',
        'Real-time cost monitoring',
        'Predictive cost analytics'
      ],
      bestPractices: [
        'Implement tagging strategies',
        'Regular usage reviews',
        'Automated policy enforcement',
        'Cross-functional FinOps teams'
      ]
    };
  }

  getTechnologyTrendsData() {
    return {
      emergingTechnologies: [
        'Serverless computing expansion',
        'Container orchestration maturity',
        'Edge computing integration',
        'Quantum computing preparation'
      ],
      adoptionRates: {
        containers: '78% of enterprises',
        serverless: '45% of enterprises',
        aiml: '67% of enterprises',
        iot: '34% of enterprises'
      },
      futureOutlook: [
        'Increased automation in infrastructure',
        'Green computing initiatives',
        'Hybrid and multi-cloud standardization',
        'AI-driven operations becoming norm'
      ],
      investmentAreas: [
        'Cloud-native development',
        'DevOps and CI/CD',
        'Data and analytics',
        'Security and compliance'
      ]
    };
  }

  getComplianceUpdatesData() {
    return {
      recentChanges: [
        'SOC 2 Type II requirements updated',
        'New data residency requirements in EU',
        'Enhanced PCI DSS v4.0 standards',
        'Industry-specific compliance frameworks'
      ],
      upcomingDeadlines: [
        'GDPR compliance audit extensions',
        'New cybersecurity reporting requirements',
        'Updated financial services regulations'
      ],
      bestPractices: [
        'Continuous compliance monitoring',
        'Automated compliance reporting',
        'Regular compliance assessments',
        'Staff training and awareness'
      ],
      tools: [
        'Compliance automation platforms',
        'Risk assessment tools',
        'Audit management systems',
        'Policy management solutions'
      ]
    };
  }

  async getMarketTrends(researchPlan) {
    // Simulate getting current market trends
    return {
      cloudAdoption: {
        currentRate: '94% of enterprises use cloud',
        growthProjection: '15% increase in cloud workloads yearly',
        drivingFactors: ['Digital transformation', 'Cost efficiency', 'Scalability']
      },
      spendingPatterns: {
        averageCloudBudget: '$2.4M per enterprise',
        budgetGrowth: '23% year-over-year',
        topSpendingAreas: ['Compute', 'Storage', 'Networking', 'Security']
      },
      industrySpecific: this.getIndustrySpecificTrends(researchPlan.industryContext)
    };
  }

  getIndustrySpecificTrends(industryContext) {
    const trends = {
      financial_services: [
        'Open banking driving cloud adoption',
        'RegTech solutions gaining traction',
        'Real-time payments infrastructure growth'
      ],
      healthcare: [
        'Telemedicine platform expansion',
        'AI-driven diagnostics adoption',
        'Patient data analytics growth'
      ],
      retail: [
        'Omnichannel customer experience focus',
        'Supply chain visibility improvements',
        'Personalization engine investments'
      ],
      general: [
        'Remote work infrastructure permanent',
        'Data analytics capabilities expansion',
        'Sustainability initiatives integration'
      ]
    };

    return trends[industryContext] || trends.general;
  }

  async getCompetitiveInsights(researchPlan) {
    return {
      marketDynamics: {
        competitionIntensity: 'High',
        priceCompetition: 'Moderate to High',
        innovationRate: 'Rapid',
        customerSwitchingCost: 'Medium to High'
      },
      keyDifferentiators: [
        'Service breadth and depth',
        'Global infrastructure coverage',
        'Security and compliance capabilities',
        'Developer experience and tools'
      ],
      strategicMoves: [
        'Industry-specific solution development',
        'Partner ecosystem expansion',
        'Sustainability initiatives',
        'AI/ML service integration'
      ]
    };
  }

  async getTechnologyTrends(researchPlan) {
    return {
      currentTrends: [
        'Microservices architecture adoption',
        'Infrastructure as Code standardization',
        'Observability platform integration',
        'Security-first development practices'
      ],
      emergingTechnologies: [
        'WebAssembly for cloud computing',
        'Confidential computing expansion',
        'Quantum-safe cryptography preparation',
        'Carbon-aware computing'
      ],
      adoptionTimeline: {
        immediate: ['Container orchestration', 'CI/CD pipelines'],
        shortTerm: ['Service mesh', 'GitOps'],
        longTerm: ['Quantum computing', 'Neuromorphic computing']
      }
    };
  }

  async analyzeIndustryData({ accountId, industryData, marketTrends, competitiveInsights, technologyTrends, query, context }) {
    const systemPrompt = this.getSystemPrompt();
    const userPrompt = `
Analyze industry and market data to provide context for AWS Account ${accountId} optimization:

Industry Data:
${JSON.stringify(industryData, null, 2)}

Market Trends:
${JSON.stringify(marketTrends, null, 2)}

Competitive Insights:
${JSON.stringify(competitiveInsights, null, 2)}

Technology Trends:
${JSON.stringify(technologyTrends, null, 2)}

Query Context: ${query}
Account Context: ${JSON.stringify(context, null, 2)}

Provide comprehensive industry analysis including:
1. Market position assessment relative to industry benchmarks
2. Competitive advantages and disadvantages analysis
3. Industry-specific optimization opportunities
4. Technology adoption recommendations
5. Market trend implications for AWS strategy
6. Risk factors from industry perspective
7. Future-proofing recommendations

Format response as JSON with:
- marketPositionAnalysis: How the account compares to industry benchmarks
- competitiveAnalysis: Competitive positioning and opportunities
- industryOptimizations: Industry-specific optimization recommendations
- technologyRecommendations: Technology adoption guidance based on trends
- marketImplications: How market trends impact AWS strategy
- industryRisks: Industry-specific risks and challenges
- futureStrategy: Future-proofing recommendations based on emerging trends
- benchmarkComparison: Detailed comparison with industry standards
`;

    try {
      const response = await this.invokeBedrockModelWithSystemPrompt(systemPrompt, userPrompt);
      return response;
    } catch (error) {
      this.logger.error('Failed to analyze industry data:', error);
      return {
        marketPositionAnalysis: 'Analysis unavailable due to AI model error',
        industryRisks: ['Unable to assess industry risks'],
        error: error.message
      };
    }
  }

  async generateIndustryRecommendations({ accountId, analysis, industryData, context }) {
    const systemPrompt = `You are an industry analyst and cloud strategy consultant with expertise in market trends and competitive intelligence. Generate strategic recommendations that leverage industry insights to optimize AWS usage and positioning.`;
    
    const userPrompt = `
Generate industry-informed strategic recommendations for AWS Account ${accountId}:

Industry Analysis:
${JSON.stringify(analysis, null, 2)}

Industry Data Summary:
${JSON.stringify(industryData, null, 2)}

Context:
${JSON.stringify(context, null, 2)}

Generate specific recommendations with:
1. Strategic positioning improvements
2. Industry-specific optimizations
3. Competitive advantage strategies
4. Technology adoption roadmap
5. Market opportunity capitalizations
6. Risk mitigation strategies

Format response as JSON with:
- topRecommendations: Top 5 industry-informed strategic recommendations
- strategicPositioning: Recommendations for improving market position
- industryOptimizations: Industry-specific cloud optimizations
- competitiveStrategies: Strategies to gain competitive advantage
- technologyRoadmap: Technology adoption roadmap based on industry trends
- marketOpportunities: How to capitalize on market opportunities
- riskMitigation: Industry risk mitigation strategies
- implementationStrategy: Phased approach to implementing recommendations
- successMetrics: KPIs to measure success of industry-informed strategies
`;

    try {
      const response = await this.invokeBedrockModelWithSystemPrompt(systemPrompt, userPrompt);
      return response;
    } catch (error) {
      this.logger.error('Failed to generate industry recommendations:', error);
      return {
        topRecommendations: [],
        strategicPositioning: ['Unable to generate recommendations due to AI model error'],
        error: error.message
      };
    }
  }

  extractIndustryInsights(industryAnalysis, industryRecommendations) {
    const insights = [];

    // Market positioning insight
    if (industryAnalysis.benchmarkComparison?.performanceGap > 20) {
      insights.push({
        category: 'market_positioning',
        insight: 'Significant performance gap compared to industry benchmarks',
        severity: 'high',
        gap: industryAnalysis.benchmarkComparison.performanceGap
      });
    }

    // Competitive advantage insight
    if (industryAnalysis.competitiveAnalysis?.advantageScore > 80) {
      insights.push({
        category: 'competitive_advantage',
        insight: 'Strong competitive positioning identified in industry analysis',
        severity: 'low',
        score: industryAnalysis.competitiveAnalysis.advantageScore
      });
    }

    // Technology adoption insight
    if (industryAnalysis.technologyRecommendations?.criticalAdoptions?.length > 0) {
      insights.push({
        category: 'technology_adoption',
        insight: `${industryAnalysis.technologyRecommendations.criticalAdoptions.length} critical technology adoptions recommended`,
        severity: 'medium',
        technologies: industryAnalysis.technologyRecommendations.criticalAdoptions
      });
    }

    // Market opportunity insight
    if (industryRecommendations.marketOpportunities?.highPotential?.length > 0) {
      insights.push({
        category: 'market_opportunities',
        insight: 'High-potential market opportunities identified from industry trends',
        severity: 'medium',
        opportunities: industryRecommendations.marketOpportunities.highPotential
      });
    }

    // Industry risk insight
    if (industryAnalysis.industryRisks?.highRisk?.length > 0) {
      insights.push({
        category: 'industry_risks',
        insight: `${industryAnalysis.industryRisks.highRisk.length} high-risk industry factors identified`,
        severity: 'high',
        risks: industryAnalysis.industryRisks.highRisk
      });
    }

    return insights;
  }

  identifyIndustryRisks(industryAnalysis) {
    const riskFactors = [];

    // Market disruption risk
    if (industryAnalysis.marketImplications?.disruptionRisk === 'high') {
      riskFactors.push({
        type: 'market_disruption',
        severity: 'high',
        description: 'High market disruption risk identified from industry trends',
        impact: 'Potential business model changes and competitive pressure'
      });
    }

    // Technology obsolescence risk
    if (industryAnalysis.technologyRecommendations?.obsolescenceRisk?.length > 0) {
      riskFactors.push({
        type: 'technology_obsolescence',
        severity: 'medium',
        description: `${industryAnalysis.technologyRecommendations.obsolescenceRisk.length} technologies at risk of obsolescence`,
        impact: 'Need for technology stack modernization'
      });
    }

    // Competitive pressure risk
    if (industryAnalysis.competitiveAnalysis?.competitivePressure === 'high') {
      riskFactors.push({
        type: 'competitive_pressure',
        severity: 'medium',
        description: 'High competitive pressure in market segment',
        impact: 'Need for differentiation and cost optimization'
      });
    }

    // Regulatory change risk
    if (industryAnalysis.industryRisks?.regulatoryChanges?.length > 0) {
      riskFactors.push({
        type: 'regulatory_changes',
        severity: 'medium',
        description: 'Upcoming regulatory changes may impact operations',
        impact: 'Compliance requirements and operational adjustments needed'
      });
    }

    return riskFactors;
  }

  getMockIndustryData(researchPlan) {
    return {
      [this.researchCategories.cloudMarket]: this.getCloudMarketData(),
      [this.researchCategories.competitiveAnalysis]: this.getCompetitiveAnalysisData(),
      [this.researchCategories.technologyTrends]: this.getTechnologyTrendsData()
    };
  }
}

module.exports = InternetAgent;
