const { InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
const BaseAgent = require('./base-agent');

class CostIntelligenceAgent extends BaseAgent {
  constructor(config) {
    super({
      ...config,
      agentName: 'CostIntelligenceAgent',
      specialization: 'AWS cost analysis, optimization recommendations, and spend insights'
    });

    this.costThresholds = {
      highGrowthRate: 20, // % monthly growth
      unusualSpendIncrease: 50, // % increase from baseline
      optimizationOpportunity: 1000 // $ monthly savings threshold
    };
  }

  async analyze({ accountId, query, context, conversationId }) {
    this.logger.info(`Cost Intelligence Agent analyzing account ${accountId}`, { conversationId });

    try {
      // Get cost data from AWS MCP server
      const costData = await this.getCostData(accountId);
      const trustedAdvisorCost = await this.getTrustedAdvisorCostRecommendations(accountId);
      const reservedInstanceRecommendations = await this.getReservedInstanceRecommendations(accountId);
      
      // Analyze cost patterns using Bedrock
      const costAnalysis = await this.analyzeCostPatterns({
        accountId,
        costData,
        trustedAdvisorCost,
        reservedInstanceRecommendations,
        query
      });

      // Generate cost optimization recommendations
      const optimizationRecommendations = await this.generateOptimizationRecommendations({
        accountId,
        costData,
        trustedAdvisorCost,
        analysis: costAnalysis
      });

      return {
        agentName: this.agentName,
        timestamp: new Date().toISOString(),
        accountId,
        analysis: {
          costData,
          costAnalysis,
          optimizationRecommendations,
          trustedAdvisorCost,
          reservedInstanceRecommendations
        },
        insights: this.extractKeyInsights(costAnalysis, optimizationRecommendations),
        recommendations: optimizationRecommendations.topRecommendations || [],
        riskFactors: this.identifyRiskFactors(costData, costAnalysis),
        confidence: 0.9
      };

    } catch (error) {
      this.logger.error('Cost Intelligence Agent analysis failed:', error);
      throw new Error(`Cost analysis failed: ${error.message}`);
    }
  }

  async getCostData(accountId) {
    try {
      if (!this.mcpClients.aws) {
        throw new Error('AWS MCP client not available');
      }

      // Use MCP client to get cost data from Cost Explorer
      const costDataResponse = await this.mcpClients.aws.callTool('getCostAndUsage', {
        accountId,
        granularity: 'MONTHLY',
        startDate: this.getDateRange().start,
        endDate: this.getDateRange().end,
        groupBy: [
          { type: 'DIMENSION', key: 'SERVICE' },
          { type: 'DIMENSION', key: 'REGION' }
        ],
        metrics: ['BlendedCost', 'UnblendedCost', 'UsageQuantity']
      });

      return {
        monthlySpend: costDataResponse.monthlyCosts || [],
        serviceBreakdown: costDataResponse.serviceBreakdown || [],
        regionBreakdown: costDataResponse.regionBreakdown || [],
        totalSpend: costDataResponse.totalSpend || 0,
        monthlyGrowthRate: costDataResponse.monthlyGrowthRate || 0,
        forecastedSpend: costDataResponse.forecastedSpend || {}
      };

    } catch (error) {
      this.logger.warn('Failed to get real cost data, using fallback:', error.message);
      // Fallback to mock data if MCP client fails
      return this.getMockCostData(accountId);
    }
  }

  async getTrustedAdvisorCostRecommendations(accountId) {
    try {
      if (!this.mcpClients.aws) {
        throw new Error('AWS MCP client not available');
      }

      const trustedAdvisorResponse = await this.mcpClients.aws.callTool('getTrustedAdvisorChecks', {
        accountId,
        category: 'cost_optimizing'
      });

      return {
        checks: trustedAdvisorResponse.checks || [],
        totalPotentialSavings: trustedAdvisorResponse.totalPotentialSavings || 0,
        actionableRecommendations: trustedAdvisorResponse.actionableRecommendations || []
      };

    } catch (error) {
      this.logger.warn('Failed to get Trusted Advisor data, using fallback:', error.message);
      return this.getMockTrustedAdvisorData(accountId);
    }
  }

  async getReservedInstanceRecommendations(accountId) {
    try {
      if (!this.mcpClients.aws) {
        throw new Error('AWS MCP client not available');
      }

      const riResponse = await this.mcpClients.aws.callTool('getReservedInstanceRecommendations', {
        accountId,
        service: 'EC2-Instance'
      });

      return {
        recommendations: riResponse.recommendations || [],
        totalEstimatedMonthlySavings: riResponse.totalEstimatedMonthlySavings || 0,
        totalEstimatedOnDemandCosts: riResponse.totalEstimatedOnDemandCosts || 0
      };

    } catch (error) {
      this.logger.warn('Failed to get RI recommendations, using fallback:', error.message);
      return { recommendations: [], totalEstimatedMonthlySavings: 0 };
    }
  }

  async analyzeCostPatterns({ accountId, costData, trustedAdvisorCost, query }) {
    const prompt = `
As a Cost Intelligence Agent specializing in AWS cost analysis, analyze the following cost data for Account ${accountId}:

Cost Data:
${JSON.stringify(costData, null, 2)}

Trusted Advisor Cost Recommendations:
${JSON.stringify(trustedAdvisorCost, null, 2)}

Analysis Context: ${query}

Provide a detailed cost analysis including:
1. Spending trends and patterns
2. Cost anomalies or unusual spikes
3. Service-wise cost distribution insights
4. Regional spend optimization opportunities
5. Growth trajectory assessment
6. Budget risk assessment

Format response as JSON with:
- spendingTrends: Analysis of spending patterns over time
- costAnomalies: Unusual spending patterns or spikes
- serviceInsights: Insights about service-wise spending
- regionalOptimization: Regional cost optimization opportunities  
- growthAssessment: Analysis of cost growth trajectory
- budgetRiskAssessment: Risk factors for budget overruns
- overallHealthScore: Cost health score (0-100)
`;

    try {
      const response = await this.invokeBedrockModel(prompt);
      return response;
    } catch (error) {
      this.logger.error('Failed to analyze cost patterns:', error);
      return {
        spendingTrends: 'Analysis unavailable due to AI model error',
        overallHealthScore: 50,
        error: error.message
      };
    }
  }

  async generateOptimizationRecommendations({ accountId, costData, trustedAdvisorCost, analysis }) {
    const prompt = `
As a Cost Optimization Specialist, generate actionable cost optimization recommendations for AWS Account ${accountId}:

Current Cost Analysis:
${JSON.stringify(analysis, null, 2)}

Trusted Advisor Recommendations:
${JSON.stringify(trustedAdvisorCost, null, 2)}

Generate specific, actionable recommendations with:
1. High-impact optimizations (>$1000/month savings)
2. Quick wins (easy to implement, <$500/month savings)
3. Long-term strategic optimizations
4. Risk mitigation recommendations
5. Cost governance improvements

Format response as JSON with:
- topRecommendations: Top 5 recommendations with estimated savings
- quickWins: Easy-to-implement optimizations
- strategicRecommendations: Long-term optimization strategies
- governanceRecommendations: Cost management process improvements
- implementationPriority: Priority ranking with effort vs impact
- totalPotentialSavings: Estimated total monthly savings
`;

    try {
      const response = await this.invokeBedrockModel(prompt);
      return response;
    } catch (error) {
      this.logger.error('Failed to generate optimization recommendations:', error);
      return {
        topRecommendations: [],
        totalPotentialSavings: 0,
        error: error.message
      };
    }
  }

  extractKeyInsights(costAnalysis, optimizationRecommendations) {
    const insights = [];

    // Extract insights from cost analysis
    if (costAnalysis.spendingTrends) {
      insights.push({
        category: 'spending_trends',
        insight: 'Monthly spending trend analysis completed',
        details: costAnalysis.spendingTrends
      });
    }

    if (costAnalysis.costAnomalies) {
      insights.push({
        category: 'cost_anomalies',
        insight: 'Cost anomalies detected requiring attention',
        details: costAnalysis.costAnomalies
      });
    }

    // Extract insights from optimization recommendations
    if (optimizationRecommendations.totalPotentialSavings > this.costThresholds.optimizationOpportunity) {
      insights.push({
        category: 'optimization_opportunity',
        insight: `Significant cost optimization opportunity of $${optimizationRecommendations.totalPotentialSavings}/month identified`,
        impact: 'high',
        savings: optimizationRecommendations.totalPotentialSavings
      });
    }

    return insights;
  }

  identifyRiskFactors(costData, costAnalysis) {
    const riskFactors = [];

    // High growth rate risk
    if (costData.monthlyGrowthRate > this.costThresholds.highGrowthRate) {
      riskFactors.push({
        type: 'high_growth_rate',
        severity: 'high',
        description: `Monthly cost growth rate of ${costData.monthlyGrowthRate}% exceeds threshold`,
        impact: 'Budget overrun risk'
      });
    }

    // Cost health score risk
    if (costAnalysis.overallHealthScore < 60) {
      riskFactors.push({
        type: 'poor_cost_health',
        severity: 'medium',
        description: `Cost health score of ${costAnalysis.overallHealthScore} indicates optimization needed`,
        impact: 'Inefficient resource utilization'
      });
    }

    return riskFactors;
  }

  getDateRange() {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setMonth(endDate.getMonth() - 6); // 6 months of data

    return {
      start: startDate.toISOString().split('T')[0],
      end: endDate.toISOString().split('T')[0]
    };
  }

  getMockCostData(accountId) {
    // Mock data for demonstration
    return {
      monthlySpend: [
        { month: '2025-01', amount: 12543.67 },
        { month: '2025-02', amount: 13234.12 },
        { month: '2025-03', amount: 14567.89 }
      ],
      serviceBreakdown: [
        { service: 'EC2', cost: 4521.23, percentage: 36 },
        { service: 'RDS', cost: 2134.45, percentage: 17 },
        { service: 'S3', cost: 1876.32, percentage: 15 }
      ],
      totalSpend: 14567.89,
      monthlyGrowthRate: 8.5
    };
  }

  getMockTrustedAdvisorData(accountId) {
    return {
      checks: [
        {
          name: 'EC2 Reserved Instances',
          status: 'Warning',
          description: 'Consider reserved instances for 15 EC2 instances',
          estimatedSavings: 2400
        },
        {
          name: 'Idle Load Balancers', 
          status: 'Action',
          description: '2 load balancers with no backend instances',
          estimatedSavings: 36
        }
      ],
      totalPotentialSavings: 2436,
      actionableRecommendations: 2
    };
  }
}

module.exports = CostIntelligenceAgent;
