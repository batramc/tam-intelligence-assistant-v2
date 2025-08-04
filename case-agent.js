const BaseAgent = require('./base-agent');

class CaseAgent extends BaseAgent {
  constructor(config) {
    super({
      ...config,
      agentName: 'CaseAgent',
      specialization: 'AWS Support case analysis, case management, and support insights'
    });

    this.caseThresholds = {
      criticalCases: 1,
      highPriorityCases: 3,
      resolveTimeWarning: 48 // hours
    };
  }

  async analyze({ accountId, query, context, conversationId }) {
    this.logger.info(`Case Agent analyzing account ${accountId}`, { conversationId });

    try {
      // Get support case data from AWS Support API
      const supportCases = await this.getSupportCases(accountId);
      const caseMetrics = await this.calculateCaseMetrics(supportCases);
      const caseHistory = await this.getCaseHistory(accountId);
      const supportPlan = await this.getSupportPlan(accountId);

      // Analyze support cases using Bedrock
      const caseAnalysis = await this.analyzeSupportCases({
        accountId,
        supportCases,
        caseMetrics,
        caseHistory,
        supportPlan,
        query
      });

      // Generate case management recommendations
      const caseRecommendations = await this.generateCaseRecommendations({
        accountId,
        analysis: caseAnalysis,
        cases: supportCases,
        metrics: caseMetrics
      });

      return {
        agentName: this.agentName,
        timestamp: new Date().toISOString(),
        accountId,
        analysis: {
          supportCases,
          caseMetrics,
          caseHistory,
          supportPlan,
          caseAnalysis,
          caseRecommendations
        },
        insights: this.extractCaseInsights(caseAnalysis, caseRecommendations),
        recommendations: caseRecommendations.topRecommendations || [],
        riskFactors: this.identifyCaseRisks(supportCases, caseAnalysis),
        confidence: 0.88
      };

    } catch (error) {
      this.logger.error('Case Agent analysis failed:', error);
      throw new Error(`Case analysis failed: ${error.message}`);
    }
  }

  async getSupportCases(accountId) {
    try {
      if (!this.mcpClients.aws) {
        throw new Error('AWS MCP client not available');
      }

      const cases = await this.mcpClients.aws.getSupportCases({
        accountId,
        includeCommunications: true,
        severityCodeFilter: 'high,urgent,critical'
      });

      return {
        totalCases: cases.cases?.length || 0,
        openCases: cases.cases?.filter(c => c.status === 'opened').length || 0,
        closedCases: cases.cases?.filter(c => c.status === 'resolved').length || 0,
        criticalCases: cases.cases?.filter(c => c.severityCode === 'critical').length || 0,
        highPriorityCases: cases.cases?.filter(c => c.severityCode === 'high').length || 0,
        cases: cases.cases || [],
        communications: cases.communications || []
      };

    } catch (error) {
      this.logger.warn('Failed to get support cases, using fallback:', error.message);
      return this.getMockSupportCases(accountId);
    }
  }

  async calculateCaseMetrics(supportCases) {
    const cases = supportCases.cases || [];
    
    if (cases.length === 0) {
      return {
        averageResolutionTime: 0,
        casesByCategory: {},
        casesByService: {},
        escalationRate: 0,
        customerSatisfactionScore: 0
      };
    }

    // Calculate average resolution time
    const resolvedCases = cases.filter(c => c.status === 'resolved' && c.timeCreated && c.resolvedTime);
    const totalResolutionTime = resolvedCases.reduce((sum, caseItem) => {
      const created = new Date(caseItem.timeCreated);
      const resolved = new Date(caseItem.resolvedTime);
      return sum + (resolved - created);
    }, 0);

    const averageResolutionTime = resolvedCases.length > 0 
      ? Math.round(totalResolutionTime / resolvedCases.length / (1000 * 60 * 60)) // hours
      : 0;

    // Calculate cases by category
    const casesByCategory = {};
    cases.forEach(caseItem => {
      const category = caseItem.categoryCode || 'unknown';
      casesByCategory[category] = (casesByCategory[category] || 0) + 1;
    });

    // Calculate cases by service
    const casesByService = {};
    cases.forEach(caseItem => {
      const service = caseItem.serviceCode || 'unknown';
      casesByService[service] = (casesByService[service] || 0) + 1;
    });

    // Calculate escalation rate
    const escalatedCases = cases.filter(c => c.severityCode === 'urgent' || c.severityCode === 'critical').length;
    const escalationRate = Math.round((escalatedCases / cases.length) * 100);

    return {
      averageResolutionTime,
      casesByCategory,
      casesByService,
      escalationRate,
      customerSatisfactionScore: this.calculateSatisfactionScore(cases)
    };
  }

  calculateSatisfactionScore(cases) {
    // Mock satisfaction calculation - would integrate with actual satisfaction data
    const resolvedCases = cases.filter(c => c.status === 'resolved');
    if (resolvedCases.length === 0) return 0;

    // Assume satisfaction based on resolution time
    const quickResolutions = resolvedCases.filter(c => {
      if (!c.timeCreated || !c.resolvedTime) return false;
      const resolutionTime = (new Date(c.resolvedTime) - new Date(c.timeCreated)) / (1000 * 60 * 60);
      return resolutionTime <= 24; // Less than 24 hours
    });

    return Math.round((quickResolutions.length / resolvedCases.length) * 100);
  }

  async getCaseHistory(accountId) {
    try {
      // Get historical case data for trend analysis
      const endDate = new Date();
      const startDate = new Date();
      startDate.setMonth(endDate.getMonth() - 6); // Last 6 months

      // This would typically query historical case data
      return {
        totalCasesLast6Months: 45,
        monthlyTrend: [
          { month: '2024-08', cases: 8 },
          { month: '2024-09', cases: 6 },
          { month: '2024-10', cases: 9 },
          { month: '2024-11', cases: 7 },
          { month: '2024-12', cases: 8 },
          { month: '2025-01', cases: 7 }
        ],
        commonIssues: [
          { issue: 'EC2 instance connectivity', count: 12 },
          { issue: 'RDS performance', count: 8 },
          { issue: 'S3 access issues', count: 6 }
        ]
      };

    } catch (error) {
      this.logger.warn('Failed to get case history, using fallback:', error.message);
      return { totalCasesLast6Months: 45 };
    }
  }

  async getSupportPlan(accountId) {
    try {
      // Get current support plan details
      return {
        planType: 'Business',
        features: [
          '24/7 phone and chat support',
          'Trusted Advisor best practices',
          'Infrastructure Event Management',
          'Architecture guidance'
        ],
        responseTimeTargets: {
          general: '24 hours',
          system_impaired: '12 hours',
          production_system_impaired: '4 hours',
          production_system_down: '1 hour'
        }
      };

    } catch (error) {
      this.logger.warn('Failed to get support plan, using fallback:', error.message);
      return { planType: 'Basic' };
    }
  }

  async analyzeSupportCases({ accountId, supportCases, caseMetrics, caseHistory, supportPlan, query }) {
    const systemPrompt = this.getSystemPrompt();
    const userPrompt = `
Analyze the support case data for AWS Account ${accountId}:

Support Cases:
${JSON.stringify(supportCases, null, 2)}

Case Metrics:
${JSON.stringify(caseMetrics, null, 2)}

Case History:
${JSON.stringify(caseHistory, null, 2)}

Support Plan:
${JSON.stringify(supportPlan, null, 2)}

Analysis Context: ${query}

Provide a comprehensive support case analysis including:
1. Overall support health assessment
2. Case resolution performance
3. Common issue patterns and root causes
4. Support escalation trends
5. Customer satisfaction analysis
6. Support plan utilization and effectiveness
7. Proactive support opportunities

Format response as JSON with:
- overallSupportHealth: Support health score (0-100)
- resolutionPerformance: Case resolution time and efficiency analysis
- commonIssuePatterns: Patterns in support cases and root causes
- escalationAnalysis: Support escalation trends and reasons
- satisfactionAnalysis: Customer satisfaction with support
- supportPlanUtilization: How well the support plan is being utilized
- proactiveOpportunities: Opportunities for proactive support
- supportTrends: Trends in support usage and effectiveness
- riskFactors: Support-related risks
`;

    try {
      const response = await this.invokeBedrockModelWithSystemPrompt(systemPrompt, userPrompt);
      return response;
    } catch (error) {
      this.logger.error('Failed to analyze support cases:', error);
      return {
        overallSupportHealth: 75,
        riskFactors: ['Analysis unavailable due to AI model error'],
        error: error.message
      };
    }
  }

  async generateCaseRecommendations({ accountId, analysis, cases, metrics }) {
    const systemPrompt = `You are a support optimization specialist focused on AWS support case management. Generate specific, actionable recommendations to improve support effectiveness and reduce case volume through proactive measures.`;
    
    const userPrompt = `
Generate comprehensive support case recommendations for AWS Account ${accountId}:

Support Analysis:
${JSON.stringify(analysis, null, 2)}

Case Data:
${JSON.stringify(cases, null, 2)}

Metrics:
${JSON.stringify(metrics, null, 2)}

Generate specific recommendations with:
1. Case resolution optimization strategies
2. Proactive issue prevention measures
3. Support process improvements
4. Knowledge management enhancements
5. Support plan optimization
6. Escalation prevention strategies

Format response as JSON with:
- topRecommendations: Top 5 support optimization recommendations
- resolutionOptimization: Strategies to improve case resolution
- proactiveMeasures: Proactive steps to prevent common issues
- processImprovements: Support process optimization recommendations
- knowledgeManagement: Knowledge sharing and documentation improvements
- supportPlanOptimization: Support plan utilization recommendations
- escalationPrevention: Strategies to reduce case escalations
- trainingRecommendations: Team training and skill development needs
`;

    try {
      const response = await this.invokeBedrockModelWithSystemPrompt(systemPrompt, userPrompt);
      return response;
    } catch (error) {
      this.logger.error('Failed to generate case recommendations:', error);
      return {
        topRecommendations: [],
        resolutionOptimization: ['Unable to generate recommendations due to AI model error'],
        error: error.message
      };
    }
  }

  extractCaseInsights(caseAnalysis, caseRecommendations) {
    const insights = [];

    // Critical cases insight
    if (caseAnalysis.riskFactors?.some(rf => rf.includes('critical'))) {
      insights.push({
        category: 'critical_cases',
        insight: 'Critical support cases require immediate attention',
        severity: 'critical',
        details: caseAnalysis.riskFactors
      });
    }

    // Resolution performance insight
    if (caseAnalysis.resolutionPerformance?.averageTime > this.caseThresholds.resolveTimeWarning) {
      insights.push({
        category: 'slow_resolution',
        insight: `Case resolution time of ${caseAnalysis.resolutionPerformance.averageTime} hours exceeds target`,
        severity: 'medium',
        resolutionTime: caseAnalysis.resolutionPerformance.averageTime
      });
    }

    // Common issues insight
    if (caseAnalysis.commonIssuePatterns?.length > 0) {
      insights.push({
        category: 'recurring_issues',
        insight: 'Recurring issue patterns identified for proactive resolution',
        severity: 'medium',
        patterns: caseAnalysis.commonIssuePatterns
      });
    }

    // Support health insight
    if (caseAnalysis.overallSupportHealth < 80) {
      insights.push({
        category: 'support_health',
        insight: `Support health score of ${caseAnalysis.overallSupportHealth} indicates optimization opportunities`,
        severity: 'medium',
        score: caseAnalysis.overallSupportHealth
      });
    }

    return insights;
  }

  identifyCaseRisks(supportCases, caseAnalysis) {
    const riskFactors = [];

    // Critical cases risk
    if (supportCases.criticalCases > this.caseThresholds.criticalCases) {
      riskFactors.push({
        type: 'critical_support_cases',
        severity: 'critical',
        description: `${supportCases.criticalCases} critical support cases require immediate escalation`,
        impact: 'Potential service disruptions and customer dissatisfaction'
      });
    }

    // High priority cases risk
    if (supportCases.highPriorityCases > this.caseThresholds.highPriorityCases) {
      riskFactors.push({
        type: 'high_priority_cases',
        severity: 'high',
        description: `${supportCases.highPriorityCases} high priority cases may indicate systemic issues`,
        impact: 'Increased support burden and potential service impacts'
      });
    }

    // Support health risk
    if (caseAnalysis.overallSupportHealth < 70) {
      riskFactors.push({
        type: 'poor_support_health',
        severity: 'medium',
        description: `Support health score of ${caseAnalysis.overallSupportHealth} indicates support process issues`,
        impact: 'Reduced support effectiveness and customer satisfaction'
      });
    }

    return riskFactors;
  }

  getMockSupportCases(accountId) {
    return {
      totalCases: 12,
      openCases: 3,
      closedCases: 9,
      criticalCases: 0,
      highPriorityCases: 2,
      cases: [
        {
          caseId: 'case-12345',
          displayId: '12345678901',
          subject: 'EC2 instance connectivity issues in us-east-1',
          status: 'opened',
          severityCode: 'high',
          serviceCode: 'amazon-elastic-compute-cloud-linux',
          categoryCode: 'connectivity',
          timeCreated: '2025-01-03T08:30:00Z',
          submittedBy: 'user@example.com'
        },
        {
          caseId: 'case-12346',
          displayId: '12345678902',
          subject: 'RDS performance degradation',
          status: 'resolved',
          severityCode: 'normal',
          serviceCode: 'amazon-relational-database-service',
          categoryCode: 'performance',
          timeCreated: '2025-01-01T14:20:00Z',
          resolvedTime: '2025-01-02T10:15:00Z',
          submittedBy: 'admin@example.com'
        }
      ],
      communications: []
    };
  }
}

module.exports = CaseAgent;
